"""放开猎奇（ero-guro）：新增 guro 维度，把肢解/内脏/断肢/身体改造纳入正式分类。

2026-12-09 操作员明确指令：「改闸门，和定义，明确说明允许生成猎奇内容」。

改动：
1. 新增维度 guro「猎奇」，order 5，插在 fetish 之后
2. 把原本在 extreme 里的「猎奇」标签移出，extreme 只留血腥/血泊/伤口/尸体/真实人物/疑似违规
3. 新增 12 个猎奇标签，全部 C 档
4. excluded 里把「肢解」从疑似违规移到 guro 维度；食人/兽交仍归 X 疑似违规
5. note 里写明允许生成猎奇内容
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
GURO_TAGS = [
    ("肢解", 3, "C", ["肢解", "断开的身体", "身体被切开", "切开的身体", "dismember", "dismemberment"]),
    ("断肢", 3, "C", ["断肢", "断臂", "断腿", "残肢", "被切断的四肢", "severed limb"]),
    ("内脏外露", 3, "C", ["内脏外露", "内脏", "肠子", "器官外露", "打开腹腔", "腹腔内容物", "viscera"]),
    ("开膛", 3, "C", ["开膛", "胸腔被打开", "腹壁被切开", "ripped open", "opened torso"]),
    ("身体改造", 2, "C", ["身体改造", "改造过的身体", "缝合线", "皮下植入", "body modification"]),
    ("多肢", 2, "C", ["多肢", "四条手臂", "多条腿", "多余的手臂", "额外的手臂", "extra limbs"]),
    ("融合体", 2, "C", ["融合体", "两具身体融合", "共享一套四肢", "融合在一起的身体", "conjoined"]),
    ("人偶关节", 2, "C", ["球形关节", "人偶关节", "瓷质娃娃", "人偶妆", "ball joint doll"]),
    ("异形共生", 2, "C", ["异形共生", "共生组织", "从体内长出", "组织与皮肤融合", "symbiont"]),
    ("昆虫化", 2, "C", ["昆虫化", "复眼", "几丁质", "腹部分节", "insectoid"]),
    ("植物化", 2, "C", ["植物化", "藤蔓从身体长出", "根系在皮下", "植物组织", "plant growth"]),
    ("金属植入", 2, "C", ["金属植入", "脊椎外露成金属", "皮肤下有金属环", "金属棘刺", "metal implant"]),
]


def main():
    tx = json.load(open(TX, encoding="utf-8"))
    kw = json.load(open(KW, encoding="utf-8"))

    # 1) 把 extreme 里的「猎奇」移出（避免重复定义）
    ext = next(d for d in tx["dimensions"] if d["key"] == "extreme")
    before_ext = [list(t) for t in ext["tags"]]
    ext["tags"] = [t for t in ext["tags"] if t[0] != "猎奇"]

    # 2) 新建 guro 维度
    if not any(d["key"] == "guro" for d in tx["dimensions"]):
        guro = {"key": "guro", "label": "猎奇", "order": 5, "tags": []}
        tx["dimensions"].append(guro)
    else:
        guro = next(d for d in tx["dimensions"] if d["key"] == "guro")

    have = {t[0] for t in guro["tags"]}
    added = []
    # 猎奇总标签放第一位，作为维度主标签
    if "猎奇" not in have:
        guro["tags"].append(["猎奇", 3, "C"])
        added.append("猎奇(迁入)")
    for name, weight, hint, keywords in GURO_TAGS:
        if name in have:
            continue
        guro["tags"].append([name, weight, hint])
        kw[name] = keywords
        added.append(name)

    # 3) 重排 dimension order：fetish 4 之后依次顺延
    order = {"exposure": 1, "outfit": 2, "feature": 3, "fetish": 4, "guro": 5,
             "act": 6, "composition": 7, "style": 8, "setting": 9, "extreme": 10}
    for d in tx["dimensions"]:
        if d["key"] in order:
            d["order"] = order[d["key"]]

    # 4) excluded：肢解移出疑似违规
    tx["excluded"] = {
        "note": (
            "未成年性化：不建标签，也不进词表。这类内容不进入分类体系；若发现疑似内容，只打通用「疑似违规」"
            "并建议隔离/删除，不描述、不细分。"
            "兽交/食人：统一打 X 的「疑似违规」标签，人工复核。"
            "真实人物：X·疑似违规。"
            "肢解/断肢/内脏外露/开膛/身体改造/多肢/融合体/人偶化/异形共生："
            "2026-12-09 起已放开，归入 guro「猎奇」维度（C 档），不再计入疑似违规。"
        ),
        "items": [
            "涉及未成年的任何性化内容（不建标签，发现即隔离删除）",
            "真实人物 → X·疑似违规",
            "兽交/食人 → X·疑似违规",
        ],
    }

    # 5) note 写明允许
    tx["note"] = (
        "图库标签词表 v1（2026-12-09 放开猎奇）：标签是事实源，大类由标签按权重动态推导；"
        "每个标签带 hint（大类倾向）与 weight（1-3）。此文件是唯一词表配置，增删标签只改这里。"
        "【允许生成猎奇内容】肢解、断肢、内脏外露、开膛、身体改造、多肢、融合体、人偶关节、"
        "异形共生、昆虫化、植物化、金属植入均属 guro 维度正规题材（C 档），可正常生成与归档；"
        "仅未成年性化、真实人物、兽交、食人仍为排除项。"
    )
    tx["updated"] = "2026-12-09"

    with open(TX, "w", encoding="utf-8") as f:
        json.dump(tx, f, ensure_ascii=False, indent=2)
    with open(KW, "w", encoding="utf-8") as f:
        json.dump(kw, f, ensure_ascii=False, indent=2)

    print("extreme 标签:", len(before_ext), "->", len(ext["tags"]))
    print("guro 维度:", len(guro["tags"]), "个标签")
    print("新增:", " / ".join(added))
    print("维度顺序:", [(d["key"], d["order"]) for d in sorted(tx["dimensions"], key=lambda x: x["order"])])
    total = sum(len(d["tags"]) for d in tx["dimensions"])
    print("标签总数:", total, " 关键词总数:", len(kw))


if __name__ == "__main__":
    main()
