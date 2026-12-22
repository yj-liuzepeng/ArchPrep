#!/usr/bin/env python3
"""Apply verified accuracy audit fixes to data/bank/questions.jsonl, archprep.sqlite, and stats.json.

Idempotent: safe to re-run without duplicating prefixes, flags, or edits.
"""
from __future__ import annotations

import collections
import hashlib
import json
import re
import sqlite3
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BANK_DIR = ROOT / "data" / "bank"
JSONL_PATH = BANK_DIR / "questions.jsonl"
SQLITE_PATH = BANK_DIR / "archprep.sqlite"
STATS_PATH = BANK_DIR / "stats.json"


def dump_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def norm(text: str) -> str:
    return re.sub(
        r"[^a-z0-9\u4e00-\u9fff]",
        "",
        unicodedata.normalize("NFKC", text or "").lower(),
    )


def compute_fingerprint(q: dict) -> str:
    return hashlib.sha256(
        dump_json(
            [
                norm(q["stem"]),
                q["options"],
                q["subquestions"],
                [im["url"] if isinstance(im, dict) else im for im in q["images"]],
            ]
        ).encode("utf-8")
    ).hexdigest()


def set_blank_prefix(stem: str, n: int) -> str:
    stripped = re.sub(r"^[（(]第\d+空[）)]\s*", "", stem)
    return f"(第{n}空){stripped}"


# 1. 14 pdf_supplement items verified directly against rendered original PDF pages
PDF_OPTION_FIXES: dict[str, dict[str, str]] = {
    "pdf_1ff51b9b7e7caacc": {"A": "定比码", "B": "曼彻斯特编码", "C": "不归零编码", "D": "归零编码"},
    "pdf_ef3bce3a49b10982": {"A": "封装成帧", "B": "路由选择", "C": "错误检测", "D": "透明传输"},
    "pdf_c5aac59658762d5e": {"A": "用户指导的搜索与变换方法", "B": "基于领域的方法", "C": "铅版法", "D": "看板方法"},
    "pdf_8c25bb83cbb310b9": {"A": "数据流", "B": "加工", "C": "数据存储", "D": "外部项"},
    "pdf_202f7862d0d967f4": {"A": "AD", "B": "A", "C": "AB", "D": "ABE"},
    "pdf_338ff60b6a9561a2": {
        "A": "从其他工程复制粘贴代码",
        "B": "每次重新编写项目代码",
        "C": "使用已验证过的开源软件和工具",
        "D": "复用项目文档",
    },
    "pdf_0b62882b79073265": {"A": "不可抵赖服务", "B": "鉴别服务", "C": "认证服务", "D": "机密性服务"},
    "pdf_bca7b42c2f42367b": {"A": "数据完整性", "B": "数据保密性", "C": "发送方身份", "D": "发送方不可抵赖性"},
    "pdf_6da0990cd201ae10": {
        "A": "f(0)=0，系统刚运行时不会发生故障",
        "B": "所有系统都会出现故障",
        "C": "f(x)在(0，+∞)上单调递减",
        "D": "f(x)在0到1的范围内",
    },
    "pdf_d0294dec3b1130ed": {"A": "8", "B": "9", "C": "5", "D": "3"},
    "pdf_c0b6174336866743": {"A": "10%", "B": "20%", "C": "25%", "D": "30%"},
    "pdf_ade5a2d945628176": {
        "A": "系统工程、软件工程、集成产品与过程开发、供应商采购",
        "B": "系统工程、集成产品与过程开发、供应商采购",
        "C": "软件工程、集成产品与过程开发、供应商采购",
        "D": "系统工程、软件工程、供应商采购",
    },
    "pdf_3fa505355e521158": {"A": "可裁剪", "B": "安全性", "C": "可靠性", "D": "实时性"},
    "pdf_04cbbfb164444444": {"A": "coordinating", "B": "sharing", "C": "learning", "D": "rewarding"},
}

# 2. 2019年 下半年 综合知识 multi-blank groups (missing or off-by-one (第N空) prefixes)
GROUPS_2019H2: list[list[int]] = [
    [2, 3],
    [9, 10],
    [16, 17],
    [18, 19],
    [20, 21],
    [22, 23],
    [24, 25],
    [29, 30],
    [31, 32],
    [35, 36, 37],
    [39, 40],
    [42, 43],
    [44, 45],
    [46, 47, 48],
    [49, 50],
    [51, 52, 53],
    [54, 55, 56, 57],
    [58, 59, 60, 61, 62, 63],
]

CLEAN_2020H2_CLOZE_BODY = (
    "The purpose of systems design is to specify a(n) ( ) ，which defines the technologies to be used to "
    "build the proposed information systems. This task is accomplished by analyzing the data models and "
    "process models that were initially created during ( ) . The ( ) is used to establish physical processes "
    "and data stores across a network. To complete this activity, the analyst may involve a number of system "
    "designers and ( ) , which may be involved in this activity to help address business data, process, and "
    "location issues. The key inputs to this task are the facts, recommendations, and opinions that are "
    "solicited from various sources and the approved ( ) from the decision analysis phase."
)

CLEAN_2020H2_72_EXPLANATION = (
    "正确答案：A\n"
    "【考点】专业英语阅读理解与信息系统开发阶段（需求分析与系统设计的衔接）。\n"
    "【解析】题干句意为：“该任务通过分析最初在（ ）阶段创建的数据模型和过程模型来完成。”"
    "在结构化信息系统开发方法（如 Whitten《系统分析与设计方法》）中，数据模型（如 ERD）和过程模型（如 DFD）"
    "是在需求分析（requirements analysis）阶段首次建立的，随后在系统设计阶段对其进行技术实现层面的分析与细化。\n"
    "其余选项：problem analysis（问题分析）侧重识别现有系统问题，cause-effect analysis（因果分析）分析问题成因，"
    "decision analysis（决策分析）评估候选方案并形成系统提案（对应第5空），均不负责最初创建数据与过程模型。"
)

TRAILING_SPILL_IDS = {
    "or_6cbb742c7830013e",
    "or_c8ff65fba254575b",
    "or_7cb6217ff9993cfe",
    "or_ce1c53e73971e481",
}

PARTIAL_RECALL_CASE_IDS = {
    "or_7ae281f6068a81ff",
    "or_1b5d4933d8dd2dd5",
    "or_724a9a242185d9ac",
}

DEMOTE_2024H2_PLACEHOLDER_IDS = {
    "51ff70eb39144bdcb794f1aebe66686d",  # 2024下 #5 (D: 待补充 in original PDF)
    "3cb9638d89b342dc92e4db237c2dc5bd",  # 2024下 #7 (D: 待补充 in original PDF)
    "5ad7b779fe2046ecb6f0c30a051e67fc",  # 2024下 #10 (D: 待补充 in original PDF)
}


def apply_fixes(questions: list[dict]) -> list[str]:
    modified_ids: list[str] = []
    by_paper_num = {(q["paper"], q["number"]): q for q in questions}

    # Build lookup for 2019h2 blank prefixes
    prefix_2019h2: dict[int, int] = {}
    for group in GROUPS_2019H2:
        for idx, num in enumerate(group, start=1):
            prefix_2019h2[num] = idx

    for q in questions:
        before = dump_json(q)
        qid = q["id"]

        # A. 14 pdf_supplement items verified against rendered PDF pages
        if qid in PDF_OPTION_FIXES:
            q["options"] = dict(PDF_OPTION_FIXES[qid])
            q["status"] = "pdf_supplement"
            q["review_flags"] = []

        # B. 2021年 下半年 综合知识 #7 and #8 (relational algebra OCR recovery)
        if qid in ("f037fcb6dcbe42e8aae431cc5f413720", "0b70e526abe74e29b71b0c12be239598"):
            q["stem"] = (
                q["stem"]
                .replace("关系R.S", "关系R、S")
                .replace("π1<5(σ2=5(R X S))", "π1,5(σ2=5(R × S))")
            )
        if qid == "0b70e526abe74e29b71b0c12be239598":
            q["options"] = {
                "A": "π1,5(σ2=5(R × S))",
                "B": "π1,5(σ1=4 ∧ 2=5(R × S))",
                "C": "π1,5(σ2=4(R × S))",
                "D": "π1,6(σ2=5(R × S))",
            }
            if q.get("explanation"):
                q["explanation"] = (
                    q["explanation"]
                    .replace("T1,5（o2=s（R × S））", "π1,5(σ2=5(R × S))")
                    .replace("G1=4", "σ1=4")
                    .replace("02=s", "σ2=5")
                    .replace("。2=4", "σ2=4")
                    .replace("Ti,6", "π1,6")
                    .replace("o1=4", "σ1=4")
                )
            q["status"] = "ocr_consistent"
            q["review_flags"] = []

        # C. 2024年 下半年 综合知识 #5, #6, #7, #9, #10
        if qid == "b5b7c768aa924a7d987757cd32543265":  # #6
            q["options"] = {
                "A": "控制目标、安全漏洞、控制措施和控制测试",
                "B": "控制流程、安全漏洞、控制措施和控制测试",
                "C": "控制目标、安全漏洞、控制开发和控制测试",
                "D": "控制目标、安全漏洞、控制脚本和控制测试",
            }
        if qid == "6b537a726fe44155a62c4c09251e67ee":  # #9 (CRITICAL: ans C was pointing to 待补充!)
            q["options"] = {
                "A": "相同成分规范评审、相异性确认、面对面测试",
                "B": "相同成分规范评审、相异性确认、背对背测试",
                "C": "相异成分规范评审、相异性确认、背对背测试",
                "D": "相异成分规范评审、相同性确认、背对背测试",
            }
        if qid in DEMOTE_2024H2_PLACEHOLDER_IDS:
            q["status"] = "needs_review"
            q["review_flags"] = ["选项待核对"]

        # D. 2020年 下半年 综合知识 #2 (duplicate option B + typo in C)
        if qid == "79bc709949324e78b72d2a00b6dc5b66":
            q["options"]["B"] = "该进程中T1的栈指针是不能被T2共享，但可被T3共享"
            q["options"]["C"] = "该进程中T1的栈指针是不能被T2和T3共享的"

        # E. 2020年 下半年 综合知识 #71–#75 (off-by-one blank numbers + OCR typo + hallucinated #72 explanation)
        if q["paper"] == "2020年 下半年 综合知识" and q["number"] in (71, 72, 73, 74, 75):
            blank_idx = q["number"] - 70
            q["stem"] = f"(第{blank_idx}空){CLEAN_2020H2_CLOZE_BODY}"
            if qid == "ba94e430897e4859a356e5dcd159b02c":  # #72
                q["explanation"] = CLEAN_2020H2_72_EXPLANATION
                q["status"] = "ocr_consistent"
                q["review_flags"] = []

        # F. 2019年 下半年 综合知识 multi-blank prefixes (13 pairs + 5 longer groups = 45 items)
        if q["paper"] == "2019年 下半年 综合知识" and q["number"] in prefix_2019h2:
            q["stem"] = set_blank_prefix(q["stem"], prefix_2019h2[q["number"]])

        # G. Trailing metadata / raw OCR spills in 4 open_exam_recall explanations
        if qid in TRAILING_SPILL_IDS and q.get("explanation"):
            q["explanation"] = re.split(
                r"\n---\s*\n## (?:答案汇总|数据来源表|数据来源)|\n## 答案汇总",
                q["explanation"],
                maxsplit=1,
            )[0].rstrip()

        # H. Verified OCR typos & cleanups
        if qid == "84d51ad437e34f4dbe091024f757b13f":  # 2012下 #7
            if q["options"].get("A") == "INF":
                q["options"]["A"] = "1NF"
        if qid in ("84d51ad437e34f4dbe091024f757b13f", "2e363c6401e74e7ab84a2421b31a528a"):  # 2012下 #7/#8
            for field in ("stem", "explanation"):
                if q.get(field):
                    q[field] = (
                        q[field]
                        .replace("商品代码一商品名称", "商品代码→商品名称")
                        .replace("(商品代码，供应商)一库存量", "(商品代码，供应商)→库存量")
                        .replace("供应商一联系方式。", "供应商→联系方式}。")
                        .replace("供应商一联系方式", "供应商→联系方式")
                    )
        if qid == "pdf_0b404b7bf2aa6579":  # 英语专题 #73
            if q["options"].get("B") == "untormalized":
                q["options"]["B"] = "unformalized"
        if qid in ("151431b24aa94a888e7823946b34285a", "97e8149956f644d3a39abb99dee04a57"):  # 2019下 #18/#19
            q["stem"] = q["stem"].replace("罔标", "目标")
        if qid in (
            "09af2a5a8d8e4edcb97a05df1f7f0a72",
            "9fd78075acb841a58ffbf2e93d9a1140",
            "29fe41f66f064feeb08bb0cda4aeca46",
            "320d08d5931545f0a652b82c70833043",
        ):
            for field in ("stem", "explanation"):
                if q.get(field):
                    q[field] = q[field].replace("己有", "已有")
            if qid == "29fe41f66f064feeb08bb0cda4aeca46" and q.get("explanation"):
                q["explanation"] = q["explanation"].replace("1C卡", "IC卡")
        if qid in ("ef79ac177e934df8ad274b7dd00d3439", "10e71c9b3c0245468dfd0fa3e7a5b1f2"):  # 2019下 #42/#43
            q["stem"] = q["stem"].replace("考査", "考查")
        if qid in (
            "d144d29d3b9747aa877b4b6137aa5035",
            "134cc5112d30428e8811df5eb84e05bf",
            "a2c0ff387b484853b225916eeb16ffcb",
        ):  # 2019下 #46/#47/#48
            q["stem"] = q["stem"].replace("研宄", "研究")
        if qid == "eb930cbac6834e88ba12cf3a1aef719c":  # 2019下 #62
            if q["options"].get("C") == "安全牲":
                q["options"]["C"] = "安全性"
        if qid == "be8bfb6d2e3b4cedb468ea66cd8a796a":  # 2014下 案例 #5
            q["subquestions"] = [s.replace("Memcacbed", "Memcached") for s in q["subquestions"]]
            if q.get("explanation"):
                q["explanation"] = q["explanation"].replace("数据库杏询缓存", "数据库查询缓存")
        if qid in ("3a27062af6674baf9ceda753fdae136b", "113f63069659468e8a9521431ee8d9a9"):  # 2022下 #61/#62
            q["stem"] = q["stem"].replace("末授权", "未授权").replace("安全性分折", "安全性分析")
        if qid in (
            "fbc9486ab0d64600a8a6db1052cce96c",
            "f1c402f0c42a4b8ab14ac9d1bb61d1d8",
            "9128de7b45354fcc8e1c4560ace6a96f",
            "ad53a14e8d2a43a5bb027eaf7d8585f6",
            "3e878d726dfc425b888beaaebb7e3824",
        ):  # 2020下 #59-#63
            q["stem"] = q["stem"].replace("架构黃略", "架构策略")
        if qid == "c1534036e688dab9ad882ea8":  # 2025上 #26
            if q["options"].get("B") == "初始状态态":
                q["options"]["B"] = "初始状态"
        if qid == "or_f95631792b6140d5":  # 2024下 案例 #3
            q["stem"] = q["stem"].replace("智前化", "智能化").replace("成热", "成熟")
        if qid == "or_7296dffd2fcc3d8d":  # 2026上 #27
            q["stem"] = q["stem"].replace("10-6", "10^-6").replace("10-3", "10^-3")
            q["options"] = {
                k: v.replace("10-6", "10^-6").replace("10-3", "10^-3")
                for k, v in q["options"].items()
            }
        if qid == "or_6bd1cbd4f20a1b7a":  # 2026上 #28
            q["options"] = {"A": "2^128", "B": "2^32", "C": "2^64", "D": "2^16"}
        if qid == "mock_80cf735eca8d3985":  # 2026-模拟卷4 #30
            q["stem"] = q["stem"].replace("的架构如图所示，采用了", "的架构采用了")

        # I. Flag 2026上 partial-missing recall cases cleanly (keep status=open_recall)
        if qid in PARTIAL_RECALL_CASE_IDS:
            if "部分小问解析待补" not in q["review_flags"]:
                q["review_flags"].append("部分小问解析待补")

        # Recompute fingerprint if any substantive field changed
        new_fp = compute_fingerprint(q)
        if dump_json(q) != before or q.get("fingerprint") != new_fp:
            if dump_json(q) != before:
                q["fingerprint"] = new_fp
                modified_ids.append(qid)

    assert len(by_paper_num) > 0
    return modified_ids


def sync_sqlite(questions: list[dict], modified_ids: set[str]) -> None:
    conn = sqlite3.connect(SQLITE_PATH)
    try:
        with conn:
            for q in questions:
                if q["id"] not in modified_ids:
                    continue
                conn.execute(
                    """
                    UPDATE questions
                       SET stem = ?,
                           options = ?,
                           subquestions = ?,
                           answer = ?,
                           explanation = ?,
                           status = ?,
                           review_flags = ?,
                           fingerprint = ?
                     WHERE id = ?
                    """,
                    (
                        q["stem"],
                        dump_json(q["options"]),
                        dump_json(q["subquestions"]),
                        q["answer"],
                        q["explanation"],
                        q["status"],
                        dump_json(q["review_flags"]),
                        q["fingerprint"],
                        q["id"],
                    ),
                )
        ic = conn.execute("PRAGMA integrity_check;").fetchall()
        fk = conn.execute("PRAGMA foreign_key_check;").fetchall()
        assert ic == [("ok",)], f"integrity_check failed: {ic}"
        assert fk == [], f"foreign_key_check failed: {fk}"

        # Print updated SQLite view counts for documentation
        for view in ("real_exams", "mocks", "ready_objective", "ready_objective_with_mocks", "supplements", "review"):
            cnt = conn.execute(f"SELECT COUNT(*) FROM {view}").fetchone()[0]
            print(f"sqlite view {view}: {cnt}")
    finally:
        conn.close()


def update_stats(questions: list[dict]) -> dict:
    stats = json.loads(STATS_PATH.read_text(encoding="utf-8"))
    stats["questions"] = len(questions)
    stats["flags"] = dict(collections.Counter(flag for q in questions for flag in q["review_flags"]))
    stats["status"] = dict(collections.Counter(q["status"] for q in questions))
    stats["explanations"] = sum(1 for q in questions if q.get("explanation"))
    stats["objective_with_answer"] = sum(
        1 for q in questions if q["subject"] == "综合知识" and q.get("answer")
    )
    stats["subjective_with_explanation"] = sum(
        1 for q in questions if q["subject"] != "综合知识" and q.get("explanation")
    )
    stats["distinct"] = len({q["fingerprint"] for q in questions})
    STATS_PATH.write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")
    return stats


def main() -> None:
    questions = [json.loads(line) for line in JSONL_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    modified_ids = apply_fixes(questions)
    JSONL_PATH.write_text(
        "\n".join(dump_json(q) for q in questions) + "\n",
        encoding="utf-8",
    )
    print(f"Updated {len(modified_ids)} questions in questions.jsonl")
    sync_sqlite(questions, set(modified_ids))
    stats = update_stats(questions)
    print("Updated stats.json:")
    print(json.dumps({"status": stats["status"], "flags": stats["flags"], "distinct": stats["distinct"]}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
