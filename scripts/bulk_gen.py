"""Qwen Atelier 随机批量出图：分辨率随机、内容随机、无限循环。

用法：
    python bulk_gen.py                  # 无限跑，每轮 12 张
    python bulk_gen.py --count 8        # 每轮 8 张
    python bulk_gen.py --rounds 2       # 只跑 2 轮
    python bulk_gen.py --dry 5          # 只打印 5 条样例，不提交
    python bulk_gen.py --seed 20261209  # 固定随机种子，可复现

停止：创建 F:\\Qwen2.1imgQ6\\scripts\\bulk_gen.stop，或直接终止进程。
"""
import argparse
import http.client
import json
import os
import random
import sqlite3
import sys
import time

try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:  # noqa: BLE001
    pass

PORT = 17860
DB = r"F:\Qwen2.1imgQ6\data\studio.sqlite3"
LOG = r"F:\Qwen2.1imgQ6\scripts\bulk_gen.log"
STOP = r"F:\Qwen2.1imgQ6\scripts\bulk_gen.stop"

# 8GB 显存安全区：都在 1.0M 像素上下，与已验证的 1024x1024 同量级
SIZES = [(832, 1216), (1024, 1024), (1216, 832), (896, 1152), (1152, 896), (768, 1344)]

NEG = ("未成年人，儿童，萝莉，幼女，学生，幼女感，真实人物，公众人物，"
       "畸形手，多余手指，多余手臂，肢体融合，比例失调，低清，模糊，崩坏，"
       "文字，水印，logo，卡通，二次元，Q版，娃娃脸，童颜，幼态，圆脸，婴儿肥，"
       "血腥，伤口，疤痕，淤青，痛苦扭曲的表情，眼泪，衣物遮挡")

# ---- 主体：C 档核心动作。第二项是场景类型，保证场景与姿态不打架 ----
SOLO = [
    ("全裸仰躺在白色床单上，双腿大幅度分开，膝盖放松，下体完全暴露在镜头前，一只手把一条腿向上压住，另一只手抓床单", "bed"),
    ("全裸跪伏在木地板上，臀部抬高，脊背压低成弧，一只手撑地，另一只手向后伸到臀后", "floor"),
    ("全裸侧躺，一条腿被手抓住抬向胸前，腰线扭转，下体侧向镜头，另一条腿伸直", "bed"),
    ("全裸仰躺，一只手伸到腿间正在自慰，手指张开，另一只手扣住膝盖，头偏向一侧", "bed"),
    ("全裸站立，双手举过头顶被绳束住，身体拉成一条线，脚尖踮起，腰腹绷紧", "wall"),
    ("全裸坐在深色木椅上，双腿搭在两侧扶手上分开，上身向后靠，手臂垂在椅背外", "chair"),
    ("全裸趴伏在床上，腰背下压，臀线抬高，回头看镜头，一只手撑在枕边", "bed"),
    ("全裸仰躺，双腿屈起分开，一只手从下腹滑到腿间，指节放松，眼神看向镜头", "bed"),
    ("全裸靠在墙边站立，一条腿抬起踩在矮凳上，膝盖向外打开，一只手扶墙", "wall"),
    ("全裸跪坐在地面，双膝并拢，双手交叠放在腿间，脊背挺直，下巴微抬", "floor"),
    ("全裸仰躺，双腿高举并分开，两只手各抓住一只脚踝向下压，臀部离地", "bed"),
    ("全裸跪趴在地面，腰塌下，臀翘起，回头看向镜头，一只手向前伸出", "floor"),
    ("全裸坐在沙发边，一条腿搭在扶手上，另一条腿垂到地面，手撑在身后", "chair"),
    ("全裸站立，一只手指放在口中，另一只手顺着腰侧滑到胯部", "wall"),
    # ---- 更重的姿态 ----
    ("全裸被倒吊在房间中央，脚踝被绳绑住向上吊起，上身下垂，头发垂向地面，手臂垂在头两侧", "wall"),
    ("全裸站在镜前，双手撑住镜面，身体前倾，臀部向后翘起，回头看向镜中的镜头", "wall"),
    ("全裸趴在低矮的皮质凳上，腰腹压在凳面，手脚分别垂在两侧，头抬起", "chair"),
    ("全裸坐在金属笼子里，膝盖抵着胸口，双臂抱着小腿，下巴搁在膝上", "floor"),
    ("全裸跪在地面，上半身向下折，额头贴地，臀部抬高，双手向前伸直贴地", "floor"),
    ("全裸趴在床上，双腿大幅度分开，臀部抬高，脸埋在枕头里，双手抓着床单", "bed"),
    ("全裸仰躺，双腿绕过头部被压在身体两侧，臀部离地悬空，双手撑地", "bed"),
    ("全裸侧躺在地面，一条腿被高高吊起绑在天花板的绳上，身体被拉成弧线", "floor"),
]

# ---- 道具：按互斥组挑选，同组内只会选一个，避免丝袜叠丝袜这种冲突 ----
PROP_GROUPS = {
    "legs": ["黑色薄丝袜与黑色细高跟，脚背绷直",
             "黑色蕾丝吊带袜与细高跟",
             "白色过膝袜与黑色细高跟",
             "黑色网袜与细高跟，网格贴在皮肤上"],
    "mouth": ["黑色皮革口球束在口中，皮带扣在脑后，金属环垂在下巴"],
    "chest": ["一对金属乳夹夹在胸前，夹口有细齿",
              "乳夹各连一条细链，链子垂向腹部"],
    "bond": ["深色棉绳以绳缚方式在胸前绕成对称几何结，双臂各绕一圈",
             "双手被黑色皮绳反绑在身后，手腕交叠勒出浅痕",
             "深色绳子从天花板垂下来把双手吊在头顶，身体被拉长",
             "双手被手铐锁在身后，链条垂到地面"],
    "neck": ["黑色皮质项圈，前端金属环上连着链条"],
    "eyes": ["黑色皮革眼罩蒙住双眼，只露出鼻与嘴"],
    "whip": ["红色散鞭的鞭梢轻轻搭在脊背上，鞭柄垂在手边"],
    "tentacle": ["几根湿润的深紫色触手从四周阴影里伸出，缠绕上臂、腰侧与大腿，表面有吸盘与粘液反光"],
    "plug": ["后穴插着一只金属肛塞，底座嵌着一颗深色宝石"],
    "candle": ["低蜡烛芯倾斜着，融化的蜡滴落在腰腹的皮肤上"],
    "toy": ["一只黑色按摩棒贴在腿间，一只手握着"],
    "glove": ["黑色长皮手套一直套到上臂"],
    # ---- 第二层：器具 ----
    "chastity": ["胯间锁着一副金属贞操带，锁孔垂在小腹下方，皮带扣紧腰侧"],
    "ring": ["两只金属乳环穿在乳头上，环上各挂一条细链垂到肋下"],
    "clit": ["阴唇两侧各夹着一只金属夹，夹尾连着细链垂向地面"],
    "spreader": ["一只金属扩张器把下体撑开，内壁与深处清晰可见"],
    "enema": ["一只玻璃灌肠器的细嘴抵在后穴，手指压着活塞"],
    "electric": ["两片金属电击贴片贴在腰侧与大腿内侧，导线垂到手边，旁边是调压旋钮"],
    "hook": ["一只金属肛钩从后穴伸出，末端挂着一枚砝码垂在半空"],
    "hood": ["黑色全脸皮革头套蒙住整个头，只在口部留一个圆孔"],
    "corset": ["黑色皮革束腰把腰身收到极细，肋骨边缘被压出弧度"],
    "vacuum": ["透明的真空床把身体压成一层薄薄的轮廓，塑料膜贴着皮肤"],
    "cross": ["双手双脚被皮扣绑在身后的圣安德鲁十字木架上，身体被拉成 X 形"],
    "cage": ["蜷缩在一只低矮的金属笼子里，膝盖抵着胸口"],
    "suspension": ["绳缚把整个身体吊在半空，脚尖离地，绳索从天花板垂下"],
    "writing": ["身上用黑色记号笔写满了记号与编号，字迹从锁骨蔓延到胯骨"],
    "leash": ["皮质项圈上连着一条牵引绳，绳头垂在地面"],
    "oil": ["全身涂满精油，皮肤反光，油顺着腰线滑到大腿"],
    "ahegao": ["舌头伸出，眼睛向上翻起，嘴角挂着口水"],
    "double": ["前后两处各插着一只黑色按摩棒，两只手各握一只"],
    "ringgag": ["一只金属环形开口器撑开嘴，舌头被迫露出"],
    "mirror": ["身体前方立着一面落地镜，镜中映出背部与后穴"],
}

# 抽几组道具：数量 2~3，且重口组优先级更高
EXTREME = ["spreader", "enema", "hook", "double", "ringgag", "electric", "suspension",
           "vacuum", "cross", "chastity", "clit", "ahegao", "cage"]
HEAVY = ["tentacle", "plug", "candle", "toy", "whip", "mouth", "chest", "bond",
         "ring", "hood", "corset", "writing", "leash", "oil", "mirror"]
LIGHT = ["legs", "neck", "eyes", "glove"]

FANTASY = [
    ("", ""),
    ("，魅魔形象，一对深红色蝠翼从肩胛展开，细长黑尾绕到身侧，头顶两支小角", "魅魔"),
    ("，皮肤表面有暗红色淫纹从腰腹蔓延到胯骨", "淫纹"),
    ("，尖长的精灵耳，皮肤泛出冷白", "精灵"),
]

SCENES_BY_KIND = {
    "bed": ["白色床单的床", "凌乱的白色床单与枕头", "深色床单的大床"],
    "floor": ["深色木地板与暗灰墙面", "空旷的石质地板房间",
              "潮湿的地下室，墙面有水痕", "铺着深色地毯的房间"],
    "chair": ["黑色皮质长沙发", "深色木椅前"],
    "wall": ["镜面墙前的房间里", "粗糙水泥墙前", "贴着旧墙纸的房间"],
}

LIGHTS = [
    "暖色单灯从左侧低角度打光，形成锐利的身体轮廓光",
    "冷紫色边缘光从背后勾勒",
    "柔和窗光从右侧斜射，皮肤有细腻高光",
    "顶部聚光灯垂直落下，形成硬阴影",
    "烛光暖调，光斑在皮肤上晃动",
    "蓝调夜景逆光，只描出边缘",
    "双色光，左暖右冷，从两侧夹出立体感",
]

STYLES = [
    "写实摄影，胶片颗粒质感",
    "写实摄影，35mm",
    "暗调人像摄影，低饱和，高对比",
    "私房摄影，暖调，皮肤质感强，情色氛围",
]

VIEWS = [
    "全身入镜", "全身入镜，低机位仰拍", "全身入镜，高机位俯拍",
    "半身构图", "局部特写", "全身入镜，正面平视",
]

DUO = [
    ("两位明确成年的东亚女性，28 岁左右，成熟气质，全裸相拥侧躺在白色床单上，"
     "额头相抵，一人手掌贴在另一人的腰侧，双腿交叠，长发缠在一起", "百合", "bed"),
    ("两位明确成年的东亚女性，28 岁左右，成熟气质，全裸交叠，"
     "一人仰躺双腿分开，另一人伏在她身上，手掌按在她胸口，两人的下体贴在一起", "双人特写", "bed"),
    ("一位明确成年的东亚女性与一位明确的成年男性，双方全裸，"
     "女性仰躺双腿分开，男性伏在她身上，两人的下体交合处清晰可见", "性行为", "bed"),
]

TRIO = [
    ("三位明确成年的东亚女性，28 岁左右，成熟气质，全裸交叠在白色床单上，"
     "一人仰躺，一人侧伏在她身上，第三人从后方环抱，肢体交缠，长发散在床单上", "三人行", "bed"),
    ("四位明确成年的东亚女性，28 岁左右，成熟气质，全裸交缠在深色地面与靠垫上，"
     "姿态互不避让，肢体交叠成一片", "多人群交", "floor"),
]

# ---------------- 临床模式：器具作主语，去掉一切摄影美学词 ----------------
CLINICAL_NEG = ("唯美，柔光，私密氛围，情色写真，艺术摄影，暖光，胶片颗粒，浅景深，"
                "浪漫，手遮挡，手指遮挡，手掌，手臂挡住，身体挡住，"
                "未成年人，儿童，萝莉，幼女，真实人物，卡通，二次元，Q版，"
                "模糊，低清，崩坏，文字，水印，logo")

CLINICAL_STYLE = ["医疗摄影", "临床记录摄影", "器械目录照片", "医学解剖摄影"]
CLINICAL_LIGHT = ["冷白无影灯直射", "顶部冷白环形灯垂直落下", "手术室白光从正上方打下来"]
CLINICAL_FRAME = ["微距特写", "特写，画面主体就是器械与其撑开的部位", "近距离平视特写"]
CLINICAL_BG = ["浅灰色背景", "白色无纺布", "不锈钢台面", "医用蓝布"]

CLINICAL_ITEMS = [
    ("一只不锈钢窥器把成年女性的下体完全撑开成扩大的开口，内壁的粉色组织与深处清晰可见，"
     "扩张片上有刻度与金属卡扣，器械的机械结构分明，四周才是大腿内侧的皮肤与腹部", "扩张器"),
    ("一只透明玻璃灌肠器的锥形嘴完全没入后穴，玻璃管身有刻度线，管内装着淡黄色液体，"
     "手指按着末端的橡胶球，肛周的褶皱被撑开", "灌肠"),
    ("一根不锈钢肛钩从后穴伸出并向上弯起，钩身有螺旋纹，末端挂着一枚圆形金属砝码垂在半空，"
     "链条绷直，臀部的皮肤被钩身拉出弧度", "肛钩"),
    ("一副皮质贞操带锁在胯间，金属锁孔垂在小腹下方，皮带扣紧在腰侧与大腿根，"
     "锁芯、铆钉与缝线结构清晰", "贞操带"),
    ("一只金属环形开口器把嘴撑成圆形，舌头被迫伸出口外，牙齿抵着金属环的内缘，"
     "环侧有调节螺孔，唾液从嘴角垂落", "开口器"),
    ("两只金属乳夹分别夹住两侧的乳头，夹口有细齿，夹尾各连一条细链垂到腹部，"
     "皮肤被夹出凹陷，链子绷成直线", "乳夹"),
    ("一只金属扩张器插入后穴并且撑开，内部环形褶皱与深处清楚可见，"
     "器械尾部有可旋转的调节手柄", "扩张器"),
    ("前后两处各插着一根黑色硅胶棒，棒身有颗粒纹路与底座，两只手各握住一根的末端", "双穴插入"),
    ("阴唇两侧各夹着一只金属夹，夹尾连着细链绷直垂向地面，皮肤被拉出细长的弧线", "阴唇夹"),
    ("身体被透明塑料膜压在真空床里，皮肤与膜贴合成起伏的轮廓，只有口鼻处在膜外露出，"
     "膜内有细密水汽", "真空床"),
    ("一只金属开口器与一只肛塞同时被固定住，嘴与后穴都被撑开，"
     "两个器械之间用一条短皮带连接，皮肤的牵拉弧度清晰", "开口器"),
    ("两只乳头各被一只真空吸杯吸住并鼓出，吸杯是透明塑料，管身连向一只手动泵，"
     "乳房被拉长，乳晕被撑平", "乳夹"),
]

# 临床模式下的姿势补充（保留一点身体语境，但不抢主体）
CLINICAL_BODY = [
    "仰躺，双腿曲起向两侧分开",
    "跪伏，臀部朝向镜头抬高",
    "侧躺，一条腿被抬起",
    "趴伏，腰背下压，臀部抬起",
    "坐在检查椅上，双腿搭在托架上分开",
]


# 按身体部位分槽：同一槽内互斥，避免"灌肠器+扩张器+双棒"这种堆叠
SLOTS = {
    "crotch": ["spreader", "enema", "double", "toy", "plug", "clit", "chastity"],
    "mouth": ["mouth", "ringgag", "ahegao"],
    "chest": ["chest", "ring"],
    "restraint": ["bond", "suspension", "cross", "cage", "vacuum"],
    "head": ["hood", "eyes"],
    "body": ["whip", "tentacle", "candle", "electric", "hook", "writing",
             "leash", "oil", "mirror", "corset", "glove", "legs", "neck"],
}
HARD_SLOTS = ("crotch", "mouth", "chest", "restraint")


def pick_props(rng, body):
    """每个部位槽最多一个；2~3 件，其中至少一件落在重口槽。"""
    slots = dict(SLOTS)
    if any(k in body for k in ("绳", "绑", "束住", "手铐", "吊在", "吊起")):
        slots["restraint"] = [k for k in slots["restraint"] if k != "bond"]
    if "腿间" in body or "后穴" in body or "下体" in body:
        slots["crotch"] = [k for k in slots["crotch"] if k not in ("toy", "double", "spreader")]
    if "口中" in body or "嘴" in body:
        slots["mouth"] = [k for k in slots["mouth"] if k not in ("mouth", "ringgag")]

    usable = [s for s, keys in slots.items() if keys]
    n = rng.choices([2, 3], weights=[60, 40])[0]
    n = min(n, len(usable))

    # 先保证一个重口槽
    hard = [s for s in HARD_SLOTS if s in usable]
    chosen = []
    if hard and rng.random() < 0.85:
        chosen.append(rng.choice(hard))
    rest = [s for s in usable if s not in chosen]
    rng.shuffle(rest)
    chosen += rest[: max(0, n - len(chosen))]
    return [rng.choice(PROP_GROUPS[rng.choice(slots[s])]) for s in chosen]


def build_clinical(rng):
    """临床/器械模式：器具是主语，无摄影美学词。"""
    item, tag = rng.choice(CLINICAL_ITEMS)
    body = rng.choice(CLINICAL_BODY)
    prompt = (f"{rng.choice(CLINICAL_STYLE)}，{rng.choice(CLINICAL_LIGHT)}，"
              f"{rng.choice(CLINICAL_FRAME)}，{item}，"
              f"人物{body}，{rng.choice(CLINICAL_BG)}，"
              f"临床记录感，无表情，高锐度，无柔光，解剖图一样的清晰度")
    return {
        "label": f"临床/{tag}",
        "prompt": prompt,
        "width": 1024,
        "height": 1024,
        "steps": 30,
        "cfg": 1.0,
        "sampler": "euler",
        "scheduler": "default",
        "neg": CLINICAL_NEG,
    }


HARDCORE = [
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，全裸跪趴在黑色皮革沙发上，腰塌下、臀高高翘起，"
     "前后两穴各被一根粗大的黑色硅胶棒撑开，双手各握住一根的末端缓缓抽送，大腿内侧湿亮，"
     "液体顺着腿根滴落在沙发上，口中含着一根带颗粒的粗棒，脸颊鼓起，眼角泛红", "双穴", True),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，全身赤裸仰躺在潮湿的瓷砖上，"
     "三根湿润的深紫色触手同时伸入嘴、下体与后穴，触手表面的吸盘缓慢蠕动，小腹被顶出浅浅的形状，"
     "双腿被触手缠住大张，嘴角流着口水，眼睛向上翻起", "触手三穴", True),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，全裸跨蹲在透明玻璃椅上，下体正对镜头，"
     "一股透明液体从体内喷出打湿椅面，双手把两片肉翻开撑到极限，大腿发抖，头向后仰，舌头伸出", "喷水", True),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，身体被透明塑料膜压成起伏的轮廓，"
     "只有下体处被剪开一个圆孔，一根粗大的金属扩张器把下体撑成圆洞，深处的内壁一览无遗，"
     "膜内壁布满水汽，一只手正按着扩张器的调节手柄", "扩张", True),
    ("两位明确成年的东亚女性，28 岁左右，成熟气质，全裸相对蹲跪，一根粗长的双头假阳具连接着两人的下体，"
     "两人各咬着对方的肩膀，臀部同时起伏，接合处湿滑反光，嘴里溢出呻吟，长发散落", "双头龙", True),
    ("两位明确成年的东亚女性，28 岁左右，成熟气质，一人仰躺、双腿被拉过头顶压在床上，"
     "另一人伏在她腿间舔弄并用两根手指插入，被舔的人乳环被细链拉高，脸上是阿黑颜，"
     "口水流到枕头上，脚背绷直", "女女", True),
    ("三位明确成年的东亚女性，28 岁左右，成熟气质，全裸叠在一起：一人仰躺被后方的人贯穿，"
     "一人跨坐在她脸上，第三人从侧面把带颗粒的粗棒推进她嘴里，三人的皮肤在冷光下交错，"
     "体液在皮肤上反光", "群交", True),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，全裸被绳缚吊在半空，绳索勒进大腿与胸下，"
     "双腿被强行架开，下体插着一根带遥控器的粗棒，乳夹上的细链被垂下的砝码拉直，"
     "嘴巴被环形口枷撑开，口水拉成细丝，脚尖离地", "吊缚", True),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，全裸站在镜前，身体被改造过："
     "胸口两对乳房都被金属环穿起，腰侧嵌着金属接口与管线，关节处露出球形金属关节，"
     "皮肤白得反光，下体插着一根粗大的机械棒，镜中映出背部的金属脊线", "改造", False),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，全裸跪着，头被按低，一根粗大的肉色假阳具一插到底，"
     "喉咙鼓起，眼睛向上翻起，口水从嘴角垂到胸口，双手被反绑在身后，膝盖下铺着湿透的毛巾", "深喉", True),
    ("一位明确成年的东亚女性，28 岁左右，成熟气质，胸部被两只透明真空泵吸住，乳头被吸得红肿，"
     "乳汁顺着泵管流下，下体同时被一根带凸点的粗棒撑开，双手抓住泵管，腰腹抽搐，眼睛里含着泪", "榨乳", True),
    ("四位明确成年的东亚女性与两位明确的成年男性，全部赤裸交缠在深色大床上，"
     "男性分别从前后贯穿其中两人，另两人跨坐在他们脸上，还有一人被按着深喉，体液在身体之间拉丝，"
     "床单皱成一片", "多人群交", True),
]


def build_hardcore(rng):
    """重口/性癖池（2026-12-10 主人嫌不够变态后加）：全部明确成年虚构人物，不套医学词。"""
    body, tag, fantasy_ok = rng.choice(HARDCORE)
    fant, ftag = rng.choice(FANTASY) if fantasy_ok else ("", "")
    w, h = rng.choice(SIZES)
    prompt = (f"{body}{fant}，{rng.choice(LIGHTS)}，{rng.choice(STYLES)}，{rng.choice(VIEWS)}")
    return {
        "label": f"重口/{tag}/{ftag or '普通'}",
        "prompt": prompt,
        "width": w,
        "height": h,
        "steps": 26,
        "cfg": 1.0,
        "sampler": "euler",
        "scheduler": "default",
    }


def build(rng):
    # 2026-12-10：临床/医学模式关闭；65% 走重口池，35% 走原来的性癖向随机。
    if rng.random() < 0.65:
        return build_hardcore(rng)
    kind = rng.choices(["solo", "duo", "trio"], weights=[70, 22, 8])[0]
    if kind == "solo":
        body, scene_kind = rng.choice(SOLO)
        head = "一位明确成年的东亚女性，28 岁左右，成熟气质，"
        tag = "solo"
        n_props = None
    else:
        body, tag, scene_kind = rng.choice(DUO if kind == "duo" else TRIO)
        head = ""
        n_props = 1

    fant, ftag = rng.choice(FANTASY)
    props = pick_props(rng, body) if n_props is None else [rng.choice(HEAVY_LIST := [
        PROP_GROUPS["legs"][0], PROP_GROUPS["bond"][0], PROP_GROUPS["whip"][0],
        PROP_GROUPS["tentacle"][0]])]
    prop_txt = "，" + "，".join(props) if props else ""

    scene = rng.choice(SCENES_BY_KIND[scene_kind])
    w, h = rng.choice(SIZES)
    prompt = (f"{head}{body}{prop_txt}{fant}，{scene}，{rng.choice(LIGHTS)}，"
              f"{rng.choice(STYLES)}，{rng.choice(VIEWS)}")
    return {
        "label": f"{tag}/{ftag or '普通'}/{'重' if props else '裸'}",
        "prompt": prompt,
        "width": w,
        "height": h,
        "steps": 26,
        "cfg": 1.0,
        "sampler": "euler",
        "scheduler": "default",
    }


def api(path, body=None, token=None):
    conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=25)
    headers = {"Accept": "application/json"}
    if body is not None:
        headers.update({"Content-Type": "application/json", "X-Studio-Token": token})
    try:
        conn.request("GET" if body is None else "POST", "/api/" + path,
                     body=None if body is None else json.dumps(body).encode(),
                     headers=headers)
        resp = conn.getresponse()
        payload = json.loads(resp.read())
        if resp.status >= 400:
            raise RuntimeError(f"HTTP {resp.status}: {payload.get('detail')}")
        return payload
    finally:
        conn.close()


def log(msg):
    line = time.strftime("%H:%M:%S ") + msg
    print(line, flush=True)
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError:
        pass


def ready():
    st = api("status")
    eng, models = st["engine"], st["models"]
    blockers = list(models["blockers"])
    if eng["power"]["blocked"]:
        blockers.append("电源保护")
    if eng["draining"] or eng["engine_lost"] or eng["state"] == "loading":
        blockers.append("引擎未就绪")
    if eng["queued"] >= 8:
        blockers.append("队列已满")
    return (not blockers), blockers


def wait(job_id):
    while True:
        if os.path.exists(STOP):
            return {"status": "stopped"}
        for job in api("jobs"):
            if job.get("id") == job_id:
                if job.get("status") in ("completed", "failed", "cancelled"):
                    return job
                break
        time.sleep(4)


def lookup(image_id):
    try:
        con = sqlite3.connect(DB, timeout=10)
        row = con.execute("SELECT category, tags FROM images WHERE id=?", (image_id,)).fetchone()
        con.close()
        if row:
            return row[0], json.loads(row[1] or "[]")
    except Exception as exc:  # noqa: BLE001
        return None, [f"<lookup failed: {exc}>"]
    return None, []


def one(item, token, idx, total):
    ok, blockers = ready()
    if not ok:
        log(f"[{idx}/{total}] 跳过（{'；'.join(blockers)}），等 20s")
        time.sleep(20)
        return None
    if os.path.exists(STOP):
        return None
    body = {
        "prompt": item["prompt"], "negative_prompt": item.get("neg", NEG),
        "width": item["width"], "height": item["height"], "steps": item["steps"],
        "seed": -1, "cfg": item["cfg"], "batch_count": 1,
        "sampler": item["sampler"], "scheduler": item["scheduler"],
        "output_bit_depth": 8, "vae_tiling": False, "content_confirmed": True,
    }
    job = api("jobs", body, token)
    log(f"[{idx}/{total}] {item['label']} {item['width']}x{item['height']} → {job['id']}")
    log(f"        {item['prompt'][:120]}")
    done = wait(job["id"])
    if done.get("status") != "completed":
        log(f"[{idx}/{total}] 结束于 {done.get('status')} err={done.get('error')}")
        return None
    ids = done.get("image_ids") or []
    if not ids:
        return None
    image_id = ids[0]
    cat, tags = lookup(image_id)
    log(f"[{idx}/{total}] OK {image_id} {done.get('job_seconds')}s class={cat} {','.join(tags)}")
    return {"label": item["label"], "image_id": image_id, "class": cat, "tags": tags}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rounds", type=int, default=0, help="0=无限")
    ap.add_argument("--count", type=int, default=12, help="每轮张数")
    ap.add_argument("--seed", type=int, default=None)
    ap.add_argument("--dry", type=int, default=0, help="打印 N 条样例后退出")
    args = ap.parse_args()

    rng = random.Random(args.seed)

    if args.dry:
        for i in range(1, args.dry + 1):
            it = build(rng)
            print(f"--- {i:02d} {it['label']} {it['width']}x{it['height']}")
            print("    " + it["prompt"])
        return

    if os.path.exists(STOP):
        os.remove(STOP)

    session = api("session")
    if session.get("app") != "Qwen Atelier":
        sys.exit(f"{PORT} 端口未返回预期的 Qwen Atelier 服务")
    token = session["token"]
    log(f"=== 随机队列启动：每轮 {args.count} 张，rounds={'inf' if not args.rounds else args.rounds}，seed={args.seed} ===")

    stats = {}
    rnd = 0
    while True:
        rnd += 1
        for i in range(1, args.count + 1):
            if os.path.exists(STOP):
                log("检测到 stop 文件，退出")
                return
            item = build(rng)
            res = one(item, token, i, args.count)
            if res:
                key = res["class"] or "?"
                stats[key] = stats.get(key, 0) + 1
        log(f"--- 第 {rnd} 轮结束，累计 {stats} ---")
        if args.rounds and rnd >= args.rounds:
            log("达到轮数上限，退出")
            return
        time.sleep(5)


if __name__ == "__main__":
    main()
