"""Parse curated CC BY-SA 4.0 open-source exam & mock markdown files into data/open_sources/open_bank.json.

Sources:
  - data/open_sources/awesome-ruankao/exams/ (2023下 - 2026上 real/recalled exams)
  - data/open_sources/awesome-ruankao/mocks/ (7 unique 2026 full mock exams)
  - 2026年下半年 (2026-10-24) public recalled essay prompts (explicitly tagged as recall)
"""
import collections
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OS_DIR = ROOT / "data" / "open_sources" / "awesome-ruankao"
OUT_JSON = ROOT / "data" / "open_sources" / "open_bank.json"

SOURCE_LABEL = "awesome-ruankao (CC BY-SA 4.0)"
CN_NUM = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8}


def clean_md(text: str) -> str:
    return re.sub(r"\n{3,}", "\n\n", (text or "").strip())


def stable_id(prefix: str, *parts: str) -> str:
    raw = "|".join(str(p) for p in parts)
    return f"{prefix}_" + hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


def parse_options_block(block: str) -> dict:
    """Parse A/B/C/D options from markdown lines like '- A. ...' or 'A. ...' or 'A、...'."""
    opts = {}
    cur = None
    for raw_line in block.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        if re.match(r"^(?:\*\*(?:答案|验证答案|解析|验证依据|考点|难度|参考答案)|---)", line):
            break
        m = re.match(r"^(?:[-*•]\s*)?(?:\*\*)?([A-D])(?:\*\*)?\s*[.。．、:：]\s*(.*)$", line)
        if m:
            cur = m.group(1).upper()
            opts[cur] = m.group(2).strip()
        elif cur and not line.startswith("**") and not line.startswith(">"):
            opts[cur] = (opts[cur] + " " + line).strip()
    return opts


def parse_real_choice_file(path: Path, term: str) -> list:
    """Parse 2023下 - 2026上 综合知识.md into structured single-choice items."""
    text = path.read_text(encoding="utf-8")
    # Remove trailing summary / uncollected index sections if present
    text = re.split(r"(?m)^##\s*(?:未收录|考情|统计|说明|参考来源|总结)", text)[0]

    # Match headings: '### 第1题' or '## 第1题'
    pattern = re.compile(r"(?m)^#{2,3}\s*第\s*(\d+)\s*题[^\n]*$")
    matches = list(pattern.finditer(text))
    items = []
    paper_name = f"{term[:5]} {term[5:]} 综合知识" if "年" in term else f"{term} 综合知识"
    seq = 0
    shared_passages = []  # list of (start_qno, end_qno, passage_text)

    for i, m in enumerate(matches):
        qno = int(m.group(1))
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = text[start:end].strip()
        body = re.sub(r"\n+---\s*$", "", body).strip()

        is_reconstructed = "题目方向提示重构" in body or "未收录完整题目" in body
        clean_lines = [
            l for l in body.splitlines()
            if not re.match(r"^\s*>\s*⚠️\s*\*\*注意\*\*", l)
        ]
        body_clean = "\n".join(clean_lines).strip()

        # Detect English reading passage containers (e.g. '回答第68-72题' with no options/answer)
        rng_m = re.search(r"回答第\s*(\d+)\s*[-—~至]\s*(\d+)\s*题", body_clean)
        has_any_opt = bool(re.search(r"(?m)^(?:[-*•]\s*)?(?:\*\*)?A(?:\*\*)?\s*[.。．、:：]", body_clean))
        if rng_m and not has_any_opt:
            p_start, p_end = int(rng_m.group(1)), int(rng_m.group(2))
            passage_txt = re.split(r"(?m)^\*\*答案\*\*|^---", body_clean)[0]
            passage_txt = re.sub(r"^\*\*题目\*\*[:：]?\s*", "", passage_txt).strip()
            shared_passages.append((p_start, p_end, passage_txt))
            continue

        # Check for multi-blank options in one block (e.g. 2024下: **选项（第一空）** / **选项（第二空）**)
        mb_matches = list(re.finditer(r"\*\*选项[（(]第([一二三四五1-5])空[）)]\*\*[:：]?", body_clean))

        # Extract answer & explanation
        ans_m = re.search(
            r"\*\*(?:验证)?答案[:：]?\*\*\s*[:：]?\s*([A-D](?:[\s、,，/]+[A-D])*)|\*\*(?:验证)?答案[:：]\s*([A-D](?:[\s、,，/]+[A-D])*)\*\*",
            body_clean,
        )
        ans_raw = (ans_m.group(1) or ans_m.group(2)) if ans_m else ""
        ans_letters = re.findall(r"[A-D]", ans_raw.upper())

        exp_m = re.search(
            r"\*\*(?:解析|验证依据)[:：]?\*\*\s*[:：]?\s*(.*)|\*\*(?:解析|验证依据)[:：]\s*(.*?)\*\*\s*(.*)",
            body_clean,
            re.S,
        )
        explanation = ""
        if exp_m:
            explanation = (exp_m.group(1) or ((exp_m.group(2) or "") + " " + (exp_m.group(3) or ""))).strip()
            explanation = re.sub(r"\n+---\s*$", "", explanation).strip()
            if explanation in ("（解析待补充）", "(解析待补充)", "待补充", "暂无解析"):
                explanation = ""

        # Cut body before answer to isolate stem & options
        pre_ans = body_clean[: ans_m.start()].strip() if ans_m else body_clean

        if len(mb_matches) >= 2:
            stem_raw = body_clean[: mb_matches[0].start()].strip()
            stem_raw = re.sub(r"^\*\*题目\*\*[:：]?\s*", "", stem_raw).strip()
            for bi, bm in enumerate(mb_matches):
                b_start = bm.end()
                b_end = mb_matches[bi + 1].start() if bi + 1 < len(mb_matches) else len(pre_ans)
                opts = parse_options_block(body_clean[b_start:b_end])
                letter = ans_letters[bi] if bi < len(ans_letters) else None
                seq += 1
                blank_idx = CN_NUM.get(bm.group(1), int(bm.group(1)) if bm.group(1).isdigit() else bi + 1)
                flags = ["开源回忆版"]
                if is_reconstructed:
                    flags.append("回忆版方向重构")
                if len(opts) != 4:
                    flags.append("选项待核对")
                if not letter:
                    flags.append("缺可靠答案")
                items.append(
                    dict(
                        id=stable_id("or", term, "choice", str(qno), str(blank_idx)),
                        source=SOURCE_LABEL,
                        source_type="open_exam_recall",
                        paper=paper_name,
                        term=term,
                        number=seq,
                        orig_number=qno,
                        subject="综合知识",
                        stem=clean_md(f"(第{blank_idx}空){stem_raw}"),
                        options=opts,
                        subquestions=[],
                        answer=letter,
                        explanation=clean_md(explanation),
                        review_flags=flags,
                        source_file=str(path.relative_to(ROOT)),
                    )
                )
        else:
            # Single-blank question
            # Separate stem from options
            opt_hdr = re.search(r"(?m)^\*\*选项\*\*[:：]?\s*$", pre_ans)
            if opt_hdr:
                stem_raw = pre_ans[: opt_hdr.start()].strip()
                opt_raw = pre_ans[opt_hdr.end() :].strip()
            else:
                first_opt = re.search(r"(?m)^(?:[-*•]\s*)?(?:\*\*)?A(?:\*\*)?\s*[.。．、:：]", pre_ans)
                if first_opt:
                    stem_raw = pre_ans[: first_opt.start()].strip()
                    opt_raw = pre_ans[first_opt.start() :].strip()
                else:
                    stem_raw = pre_ans
                    opt_raw = ""

            stem_raw = re.sub(r"^\*\*题目\*\*[:：]?\s*", "", stem_raw).strip()
            for ps_s, ps_e, ps_txt in shared_passages:
                if ps_s <= qno <= ps_e and len(stem_raw) < 100:
                    stem_raw = ps_txt + "\n\n" + stem_raw
                    break
            opts = parse_options_block(opt_raw)
            letter = ans_letters[0] if len(ans_letters) == 1 else (ans_letters[0] if ans_letters else None)
            seq += 1
            flags = ["开源回忆版"]
            if is_reconstructed:
                flags.append("回忆版方向重构")
            if len(opts) != 4:
                flags.append("选项待核对")
            if not letter:
                flags.append("缺可靠答案")
            items.append(
                dict(
                    id=stable_id("or", term, "choice", str(qno)),
                    source=SOURCE_LABEL,
                    source_type="open_exam_recall",
                    paper=paper_name,
                    term=term,
                    number=seq,
                    orig_number=qno,
                    subject="综合知识",
                    stem=clean_md(stem_raw),
                    options=opts,
                    subquestions=[],
                    answer=letter,
                    explanation=clean_md(explanation),
                    review_flags=flags,
                    source_file=str(path.relative_to(ROOT)),
                )
            )
    return items


def parse_real_case_file(path: Path, term: str) -> list:
    """Parse 2023下 - 2026上 案例分析.md into structured case items."""
    text = path.read_text(encoding="utf-8")
    # Cut off trailing summary section
    text = re.split(r"(?m)^##\s*\d{4}年.*(?:考情总结|总结|分析)", text)[0]

    # Match case headings: '## 试题一...', '### 2.1. 试题一...', '# 试题1'
    pattern = re.compile(
        r"(?m)^#{1,3}\s*(?:\d+\.\d+\.?\s*)?试题\s*([一二三四五六七八1-8])[^\n]*$"
    )
    matches = list(pattern.finditer(text))
    items = []
    paper_name = f"{term[:5]} {term[5:]} 案例" if "年" in term else f"{term} 案例"

    for i, m in enumerate(matches):
        heading = re.sub(r"^#+\s*", "", m.group(0)).strip()
        # Skip merged stub heading like '## 试题四、五' if it has no real content
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = text[start:end].strip()
        body = re.sub(r"\n+---\s*$", "", body).strip()
        # Strip trailing '# 批次二...' header from last item of batch 1
        body = re.sub(r"(?m)\n+#\s*批次[一二三].*$", "", body, flags=re.S).strip()

        if "试题四、五" in heading and len(body) < 300:
            continue

        # Split question description/subquestions vs reference answer
        ans_split = re.search(
            r"(?m)^(?:#{2,3}\s*(?:参考答案|答案与解析|参考解答)|(?:\*\*)?(?:参考答案|答案)[:：](?:\*\*)?\s*$)",
            body,
        )
        if ans_split:
            q_part = body[: ans_split.start()].strip()
            a_part = body[ans_split.start() :].strip()
        else:
            # Some cases put **参考答案** inline after each 问题
            q_part = body
            a_part = ""
            # Try separating per-subquestion answers into a_part while keeping questions in q_part
            ans_blocks = list(re.finditer(r"(?m)^(?:\*\*参考答案\*\*|####?\s*参考答案|\*\*答案\*\*)", body))
            if ans_blocks:
                q_lines, a_lines = [], []
                in_ans = False
                for line in body.splitlines():
                    ls = line.strip()
                    if re.match(r"^(?:###?\s*(?:问题|【问题)|####?\s*问题|\*\*【?问题)", ls):
                        in_ans = False
                        q_lines.append(line)
                    elif re.match(r"^(?:\*\*参考答案\*\*|####?\s*参考答案|\*\*答案\*\*[:：]?|\*\*解析\*\*[:：]?)", ls):
                        in_ans = True
                        a_lines.append(line)
                    else:
                        (a_lines if in_ans else q_lines).append(line)
                q_part = "\n".join(q_lines).strip()
                a_part = "\n".join(a_lines).strip()

        # Extract subquestions from q_part
        sub_pat = re.compile(r"(?m)^(?:###?\s*|####?\s*|\*\*)?【?问题\s*[1-5一二三四五]】?(?:\*\*)?.*$")
        sub_ms = list(sub_pat.finditer(q_part))
        if sub_ms:
            stem = clean_md(heading + "\n\n" + q_part[: sub_ms[0].start()].strip())
            subs = []
            for si, sm in enumerate(sub_ms):
                s_end = sub_ms[si + 1].start() if si + 1 < len(sub_ms) else len(q_part)
                subs.append(clean_md(q_part[sm.start() : s_end]))
        else:
            stem = clean_md(heading + "\n\n" + q_part)
            subs = []

        items.append(
            dict(
                id=stable_id("or", term, "case", str(i + 1), heading),
                source=SOURCE_LABEL,
                source_type="open_exam_recall",
                paper=paper_name,
                term=term,
                number=len(items) + 1,
                subject="案例分析",
                title=heading,
                stem=stem,
                options={},
                subquestions=subs,
                answer=None,
                explanation=clean_md(a_part),
                review_flags=["开源回忆版"],
                source_file=str(path.relative_to(ROOT)),
            )
        )
    return items


def parse_real_essay_file(path: Path, term: str) -> list:
    """Parse 2023下 - 2026上 论文.md into structured essay items."""
    text = path.read_text(encoding="utf-8")
    text = re.split(r"(?m)^##\s*(?:20\d\d年.*(?:考情|总结|统计)|备考建议|写作通用|数据来源)", text)[0]

    pattern = re.compile(
        r"(?m)^#{2,3}\s*(?:\d+\.\d+\.?\s*)?(?:试题|论文)\s*([一二三四1-4])[^\n]*$"
    )
    matches = list(pattern.finditer(text))
    items = []
    paper_name = f"{term[:5]} {term[5:]} 论文" if "年" in term else f"{term} 论文"

    for i, m in enumerate(matches):
        heading = re.sub(r"^#+\s*", "", m.group(0)).strip()
        start = m.end()
        end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = text[start:end].strip()
        body = re.sub(r"\n+---\s*$", "", body).strip()

        # Split prompt vs writing points / outline / analysis
        wp = re.search(
            r"(?m)^(?:#{3,4}\s*(?:写作要点|经验证的核心答题要点|参考提纲|核心考点|写作思路|参考解析|答题要点|解析)|\*\*(?:解析|写作要点|参考解析|解题思路)[:：]?\*\*[:：]?)",
            body,
        )
        if wp:
            q_part = body[: wp.start()].strip()
            a_part = body[wp.start() :].strip()
        else:
            q_part = body
            a_part = ""

        items.append(
            dict(
                id=stable_id("or", term, "essay", str(i + 1), heading),
                source=SOURCE_LABEL,
                source_type="open_exam_recall",
                paper=paper_name,
                term=term,
                number=len(items) + 1,
                subject="论文",
                title=heading,
                stem=clean_md(heading + "\n\n" + q_part),
                options={},
                subquestions=[],
                answer=None,
                explanation=clean_md(a_part),
                review_flags=["开源回忆版"],
                source_file=str(path.relative_to(ROOT)),
            )
        )
    return items


def parse_mock_volume(vol_dir: Path, vol_name: str) -> list:
    """Parse one mock exam volume (综合知识 + 案例分析 + 论文, split question & answer files)."""
    items = []

    # 1. 综合知识 (题目 + 答案)
    q_txt = (vol_dir / "综合知识_题目.md").read_text(encoding="utf-8")
    a_txt = (vol_dir / "综合知识_答案.md").read_text(encoding="utf-8")

    # Parse answers map
    ans_map = {}
    a_pat = re.compile(r"(?m)^###\s*第\s*(\d+)\s*题[^\n]*$")
    a_ms = list(a_pat.finditer(a_txt))
    for i, m in enumerate(a_ms):
        qno = int(m.group(1))
        end = a_ms[i + 1].start() if i + 1 < len(a_ms) else len(a_txt)
        blk = a_txt[m.end() : end].strip()
        am = re.search(r"\*\*答案\*\*[:：]?\s*([A-D])", blk, re.I)
        letter = am.group(1).upper() if am else None
        exp = re.sub(r"^\*\*答案\*\*[:：]?\s*[A-D]\s*", "", blk).strip()
        exp = re.sub(r"\n+---\s*$", "", exp).strip()
        ans_map[qno] = (letter, clean_md(exp))

    # Parse questions (tracking any English reading passage shared across 71-75)
    q_pat = re.compile(r"(?m)^###\s*第\s*(\d+)\s*题[^\n]*$")
    q_ms = list(q_pat.finditer(q_txt))
    # Find shared English passage before 第71题 if any
    eng_passage = ""
    eng_hdr = re.search(r"(?m)^##\s*[^\n]*英语[^\n]*$", q_txt)
    if eng_hdr:
        q71 = next((m for m in q_ms if int(m.group(1)) == 71), None)
        if q71 and q71.start() > eng_hdr.end():
            eng_passage = clean_md(q_txt[eng_hdr.end() : q71.start()])

    for i, m in enumerate(q_ms):
        qno = int(m.group(1))
        end = q_ms[i + 1].start() if i + 1 < len(q_ms) else len(q_txt)
        blk = q_txt[m.end() : end].strip()
        blk = re.sub(r"\n+##\s+.*$", "", blk, flags=re.S).strip()
        blk = re.sub(r"\n+---\s*$", "", blk).strip()

        opt_hdr = re.search(r"(?m)^\*\*选项\*\*[:：]?\s*$", blk)
        if opt_hdr:
            stem_raw = blk[: opt_hdr.start()].strip()
            opt_raw = blk[opt_hdr.end() :].strip()
        else:
            fo = re.search(r"(?m)^(?:[-*•]\s*)?(?:\*\*)?A(?:\*\*)?\s*[.。．、:：]", blk)
            stem_raw = blk[: fo.start()].strip() if fo else blk
            opt_raw = blk[fo.start() :].strip() if fo else ""

        if qno >= 71 and eng_passage and len(stem_raw) < 120:
            stem_raw = eng_passage + "\n\n" + stem_raw

        opts = parse_options_block(opt_raw)
        letter, exp = ans_map.get(qno, (None, ""))
        flags = []
        if len(opts) != 4:
            flags.append("选项待核对")
        if not letter:
            flags.append("缺可靠答案")
        items.append(
            dict(
                id=stable_id("mock", vol_name, "choice", str(qno)),
                source=SOURCE_LABEL,
                source_type="open_mock",
                paper=f"{vol_name} 综合知识",
                term=vol_name,
                number=qno,
                subject="综合知识",
                stem=clean_md(stem_raw),
                options=opts,
                subquestions=[],
                answer=letter,
                explanation=exp,
                review_flags=flags,
                source_file=str((vol_dir / "综合知识_题目.md").relative_to(ROOT)),
            )
        )

    # 2. 案例分析
    cq_txt = (vol_dir / "案例分析_题目.md").read_text(encoding="utf-8")
    ca_txt = (vol_dir / "案例分析_答案.md").read_text(encoding="utf-8")
    c_pat = re.compile(r"(?m)^##\s*试题\s*([一二三四五1-5])[^\n]*$")
    cq_ms = list(c_pat.finditer(cq_txt))
    ca_ms = list(c_pat.finditer(ca_txt))
    ca_map = {}
    for i, m in enumerate(ca_ms):
        num = CN_NUM.get(m.group(1), int(m.group(1)) if m.group(1).isdigit() else i + 1)
        end = ca_ms[i + 1].start() if i + 1 < len(ca_ms) else len(ca_txt)
        ca_map[num] = clean_md(ca_txt[m.end() : end])

    for i, m in enumerate(cq_ms):
        num = CN_NUM.get(m.group(1), int(m.group(1)) if m.group(1).isdigit() else i + 1)
        heading = re.sub(r"^#+\s*", "", m.group(0)).strip()
        end = cq_ms[i + 1].start() if i + 1 < len(cq_ms) else len(cq_txt)
        body = clean_md(re.sub(r"\n+---\s*$", "", cq_txt[m.end() : end]))
        items.append(
            dict(
                id=stable_id("mock", vol_name, "case", str(num)),
                source=SOURCE_LABEL,
                source_type="open_mock",
                paper=f"{vol_name} 案例",
                term=vol_name,
                number=num,
                subject="案例分析",
                title=heading,
                stem=clean_md(heading + "\n\n" + body),
                options={},
                subquestions=[],
                answer=None,
                explanation=ca_map.get(num, ""),
                review_flags=[],
                source_file=str((vol_dir / "案例分析_题目.md").relative_to(ROOT)),
            )
        )

    # 3. 论文
    eq_txt = (vol_dir / "论文_题目.md").read_text(encoding="utf-8")
    ea_txt = (vol_dir / "论文_答案.md").read_text(encoding="utf-8")
    e_pat = re.compile(r"(?m)^##\s*(?:论文|试题)\s*([一二三四1-4])[^\n]*$")
    eq_ms = list(e_pat.finditer(eq_txt))
    ea_ms = list(e_pat.finditer(ea_txt))
    ea_map = {}
    for i, m in enumerate(ea_ms):
        num = CN_NUM.get(m.group(1), int(m.group(1)) if m.group(1).isdigit() else i + 1)
        end = ea_ms[i + 1].start() if i + 1 < len(ea_ms) else len(ea_txt)
        ea_map[num] = clean_md(ea_txt[m.end() : end])

    for i, m in enumerate(eq_ms):
        num = CN_NUM.get(m.group(1), int(m.group(1)) if m.group(1).isdigit() else i + 1)
        heading = re.sub(r"^#+\s*", "", m.group(0)).strip()
        end = eq_ms[i + 1].start() if i + 1 < len(eq_ms) else len(eq_txt)
        body = clean_md(re.sub(r"\n+---\s*$", "", eq_txt[m.end() : end]))
        items.append(
            dict(
                id=stable_id("mock", vol_name, "essay", str(num)),
                source=SOURCE_LABEL,
                source_type="open_mock",
                paper=f"{vol_name} 论文",
                term=vol_name,
                number=num,
                subject="论文",
                title=heading,
                stem=clean_md(heading + "\n\n" + body),
                options={},
                subquestions=[],
                answer=None,
                explanation=ea_map.get(num, ""),
                review_flags=[],
                source_file=str((vol_dir / "论文_题目.md").relative_to(ROOT)),
            )
        )

    return items


def build_2026h2_recall_essays() -> list:
    """Verified public recall essay prompts from 2026年下半年 (2026-10-24) exam."""
    essays = [
        (
            1,
            "论数据湖的设计与实践",
            "【2026年下半年（10月24日）考后公开回忆版】请围绕「论数据湖的设计与实践」论题，依次从以下三个方面进行论述：\n"
            "1. 概要叙述你参与管理和开发的软件项目以及你在其中所承担的主要工作。\n"
            "2. 详细描述数据湖设计的工作步骤，并说明其特色和优势。\n"
            "3. 结合具体参与的项目，阐述如何运用数据湖相关技术，说明实际应用效果。",
            "核心考点：大数据架构、存算分离、多源异构原始数据汇聚、元数据与数据目录治理、数据湖与数据仓库（湖仓一体）协同。",
        ),
        (
            2,
            "论大模型幻觉治理技术的应用与实践",
            "【2026年下半年（10月24日）考后公开回忆版】请围绕「论大模型幻觉治理技术的应用与实践」论题，依次从以下三个方面进行论述：\n"
            "1. 概要叙述你参与管理和开发的软件项目以及你在其中所承担的主要工作。\n"
            "2. 分析知识问答与检索增强生成（RAG）场景中大模型幻觉的常见表现形式，并面向不同幻觉表现形式给出治理方案。\n"
            "3. 具体阐述项目中遇到的大模型幻觉问题和所采取的治理方案，并分析应用效果。",
            "核心考点：RAG 检索增强生成、事实性幻觉与忠实性幻觉分类、混合检索与重排、引文溯源与拒答机制、结构化校验、离线/在线评测集与护栏（Guardrails）。",
        ),
        (
            3,
            "论 IT 系统运维应用与实践（含 AI 智能运维 AIOps）",
            "【2026年下半年（10月24日）考后公开回忆版】请围绕「论 IT 系统运维应用与实践」论题，依次从以下三个方面进行论述：\n"
            "1. 概要叙述你参与管理和开发的软件项目以及你在其中所承担的主要工作。\n"
            "2. 详细描述 IT 系统运维的核心流程，说明每个步骤的具体工作内容。\n"
            "3. 结合具体项目，说明实施系统运维的过程，重点阐述在哪些环节运用了 AI 智能运维（AIOps）技术，并评估其实施效果。",
            "核心考点：IT 运维核心流程（监控告警、事件管理、问题管理、变更与发布、容量规划）、可观测性（Metrics/Logs/Traces）、AIOps 异常检测与根因定位、自动化自愈与故障演练。",
        ),
    ]
    out = []
    for num, title, stem, exp in essays:
        out.append(
            dict(
                id=stable_id("or", "2026年下半年", "essay", str(num), title),
                source="环球网校/CSDN 2026下公开回忆汇总",
                source_type="open_exam_recall",
                paper="2026年 下半年 论文",
                term="2026年下半年",
                number=num,
                subject="论文",
                title=title,
                stem=stem,
                options={},
                subquestions=[],
                answer=None,
                explanation=exp,
                review_flags=["开源回忆版"],
                source_file="data/open_sources/open_bank.json",
            )
        )
    return out


def main():
    all_items = []
    exams_dir = OS_DIR / "exams"
    for term in ["2023年下半年", "2024年上半年", "2024年下半年", "2025年上半年", "2025年下半年", "2026年上半年"]:
        tdir = exams_dir / term
        if (tdir / "综合知识.md").exists():
            all_items.extend(parse_real_choice_file(tdir / "综合知识.md", term))
        if (tdir / "案例分析.md").exists():
            all_items.extend(parse_real_case_file(tdir / "案例分析.md", term))
        if (tdir / "论文.md").exists():
            all_items.extend(parse_real_essay_file(tdir / "论文.md", term))

    all_items.extend(build_2026h2_recall_essays())

    mocks_dir = OS_DIR / "mocks"
    for vol_dir in sorted(mocks_dir.iterdir()):
        if vol_dir.is_dir():
            all_items.extend(parse_mock_volume(vol_dir, vol_dir.name))

    OUT_JSON.write_text(json.dumps(all_items, ensure_ascii=False, indent=2), encoding="utf-8")

    # Print detailed verification summary
    by_paper = collections.Counter((x["source_type"], x["paper"]) for x in all_items)
    print(f"Total parsed open-source items: {len(all_items)}")
    for (st, paper), cnt in sorted(by_paper.items()):
        sub = [x for x in all_items if x["source_type"] == st and x["paper"] == paper]
        ok_ans = sum(1 for x in sub if x["answer"] or x["explanation"])
        bad_opt = sum(1 for x in sub if x["subject"] == "综合知识" and len(x["options"]) != 4)
        print(f"  [{st:16s}] {paper:24s}: {cnt:3d} (with ans/exp={ok_ans:3d}, bad_opts={bad_opt})")


if __name__ == "__main__":
    main()
