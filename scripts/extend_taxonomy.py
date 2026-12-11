"""给 taxonomy.json 的 fetish 维度追加 18 个重口标签，并同步 tag_keywords.json。

只做加法，不改动既有标签；不改 classes / excluded / quality / display。
"""
import json
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:  # noqa: BLE001
    pass

TX = r"F:\Qwen2.1imgQ6\data\taxonomy.json"
KW = r"F:\Qwen2.1imgQ6\data\tag_keywords.json"

# name, weight, class_hint, keywords
NEW = [
    ("扩张器", 3, "C", ["扩张器", "窥器", "撑开下体", "把下体撑开", "speculum"]),
    ("灌肠", 3, "C", ["灌肠", "灌肠器", "enema"]),
    ("双穴插入", 3, "C", ["双穴", "前后两处各插", "双插", "double penetration"]),
    ("阴唇夹", 3, "C", ["阴唇夹", "阴蒂夹", "阴唇两侧各夹", "clit clamp", "labia clamp"]),
    ("贞操带", 3, "C", ["贞操带", "锁孔垂在", "chastity belt", "chastity"]),
    ("开口器", 3, "C", ["开口器", "环形开口器", "撑开嘴", "ring gag"]),
    ("阿黑颜", 3, "C", ["阿黑颜", "舌头伸出", "眼睛向上翻", "嘴角挂着口水", "ahegao"]),
    ("乳环", 3, "C", ["乳环", "乳头上穿", "穿在乳头上", "nipple ring"]),
    ("悬挂", 3, "C", ["吊在半空", "脚尖离地", "悬挂在", "倒吊", "suspension"]),
    ("真空床", 3, "C", ["真空床", "真空袋", "vacuum bed"]),
    ("十字架", 2, "C", ["圣安德鲁十字", "十字木架", "绑在十字", "st andrews cross"]),
    ("笼子", 2, "C", ["笼子", "铁笼", "in a cage"]),
    ("头套", 3, "C", ["全脸皮革头套", "头套蒙住", "皮革头套", "leather hood"]),
    ("电击", 3, "C", ["电击贴片", "电击", "electro"]),
    ("肛钩", 3, "C", ["肛钩", "肛门钩", "anal hook"]),
    ("身体写字", 2, "C", ["身上用黑色记号笔", "写满了记号", "身上写", "body writing"]),
    ("牵引绳", 2, "C", ["牵引绳", "牵绳", "leash"]),
    ("精油", 2, "B", ["全身涂满精油", "涂满精油", "精油", "oiled body", "oil slick"]),
]


def main():
    tx = json.load(open(TX, encoding="utf-8"))
    kw = json.load(open(KW, encoding="utf-8"))

    dim = next(d for d in tx["dimensions"] if d["key"] == "fetish")
    have = {t[0] for t in dim["tags"]}
    added = []
    for name, weight, hint, _ in NEW:
        if name in have:
            print(f"  跳过（已存在）: {name}")
            continue
        dim["tags"].append([name, weight, hint])
        added.append(name)

    for name, _, _, keywords in NEW:
        kw[name] = keywords

    tx["updated"] = "2026-12-09"
    tx["note"] = ("图库标签词表 v1（2026-12-09 扩充）：标签是事实源，大类由标签按权重动态推导；"
                  "每个标签带 hint（大类倾向）与 weight（1-3）。此文件是唯一词表配置，增删标签只改这里。")

    with open(TX, "w", encoding="utf-8") as f:
        json.dump(tx, f, ensure_ascii=False, indent=2)
    with open(KW, "w", encoding="utf-8") as f:
        json.dump(kw, f, ensure_ascii=False, indent=2)

    print(f"taxonomy fetish 维度: {len(have)} -> {len(dim['tags'])}")
    print("新增:", " / ".join(added))
    print(f"tag_keywords 词条总数: {len(kw)}")


if __name__ == "__main__":
    main()
