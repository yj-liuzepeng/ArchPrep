"""Build the local ArchPrep question bank from source JSON, PDF catalog, and Vision OCR.

Offline / deterministic: uses only local files under ArchPrep/data and ArchPrep/output/pdf.
Two-pass pipeline:
  Pass 1: Match all 50 canonical paper PDFs to the 1,348 web paper questions (1-to-1 aligned).
  Pass 2: Match chapter & topic PDFs (linking multi-blank questions & resolving shuffled options),
          then extract and deduplicate brand-new PDF-only supplement questions.
"""
import collections
import hashlib
import html
import json
import re
import sqlite3
import unicodedata
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
OUT = DATA / "bank"
OUT.mkdir(parents=True, exist_ok=True)


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def dump_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def norm(text: str) -> str:
    return re.sub(
        r"[^a-z0-9\u4e00-\u9fff]",
        "",
        unicodedata.normalize("NFKC", text or "").lower(),
    )


def strip_blank_prefix(text: str) -> str:
    t = re.sub(r"^\s*[【\[（(]\s*考友回忆版\s*[】\]）)]\s*", "", text or "")
    return re.sub(r"^\s*[（(]?\s*第\s*[1-9]\s*空\s*[）)/]\s*", "", t).strip()


def extract_blank_no(text: str):
    if not text:
        return None
    m = re.search(r"[（(]?\s*第\s*([1-9])\s*空\s*[）)/]", text[:90])
    if m:
        return int(m.group(1))
    m2 = re.search(r"本记录对应原题第\s*([1-9])\s*空", text)
    if m2:
        return int(m2.group(1))
    return None


def grams(text: str, n: int = 3) -> set:
    if len(text) < n:
        return {text} if text else set()
    return {text[i : i + n] for i in range(len(text) - n + 1)}


def sim(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    if a == b:
        return 1.0
    n = min(3, max(1, len(a) // 6))
    x, y = grams(a, n), grams(b, n)
    return len(x & y) / max(1, len(x))


def linestr(text: str) -> str:
    return re.sub(r"\n{3,}", "\n\n", re.sub(r"[ \t]+", " ", (text or "").strip()))


def unique(seq):
    return list(dict.fromkeys(seq))


WATERMARK_RE = re.compile(
    r"^(?:"
    r"[\W\d·•。oO◎™a-zA-Z]{0,5}(?:来?自|日|次|白|名|米|每|然|的)?软考(?:真[题匙是]?|具[题匙是]|臭题|一)?(?:app)?[\W\d]{0,3}"
    r"|[\W\d·•。oO◎a-zA-Z]{0,4}(?:久|考|真)?[题匙是]app[\W\d]{0,2}"
    r"|来自软[考。：:]?|自软考真[题匙是]?(?:app)?|软考真[题匙是]?(?:app)?|来自|中白软考真匙"
    r"|题app|Zapp|o真题app|日软考臭题app|2自软考真题app|apR|的软考真题app|考真题app"
    r")$",
    re.I,
)


def is_watermark(text: str, y: float) -> bool:
    s = text.strip()
    if not s:
        return True
    if y > 0.958 or y < 0.028:
        return True
    if len(s) <= 20 and WATERMARK_RE.fullmatch(s):
        return True
    return False


def strip_inline_watermark(text: str) -> str:
    """Remove trailing/embedded OCR watermark noise from option lines."""
    s = re.sub(
        r"(?:[\s·•。oO◎™“\"a-zA-Z0-9]{0,3}(?:来?自|白|米|久|的|每|然)?软考(?:真[题匙是]?|具[题匙是])?(?:app)?|"
        r"考真题app|久考真题app)",
        " ",
        text or "",
        flags=re.I,
    )
    return linestr(s)


def is_placeholder_option(val: str) -> bool:
    v = (val or "").strip()
    if not v:
        return True
    if re.fullmatch(r"(?:【图\d+】\s*)+", v):
        return True
    if v in ("暂缺", "选项暂缺", "缺", "无", "待补充"):
        return True
    return False


def cluster_visual_lines(raw_items):
    """Order OCR items by visual line bands (within dy <= 0.007), then left-to-right by x."""
    items = sorted(raw_items, key=lambda r: (r["y"], r["x"]))
    lines = []
    for item in items:
        if lines and abs(item["y"] - lines[-1][0]["y"]) <= 0.007:
            lines[-1].append(item)
        else:
            lines.append([item])
    ordered = []
    for line in lines:
        line.sort(key=lambda r: r["x"])
        ordered.extend(line)
    return ordered


def parse_options_from_rows(rows_before_ans):
    """Extract A/B/C/D options cleanly from 2-column or 1-column OCR rows."""
    labels = []
    for idx, (page, y, x, text) in enumerate(rows_before_ans):
        s = text.strip()
        m = re.match(r"^([A-D])[.。．、:](.*)$", s)
        if m and (x < 0.14 or 0.44 <= x <= 0.56):
            labels.append((idx, m.group(1), m.group(2).strip(), page, y, x))

    # Also catch bare 'C' or 'D' labels (OCR dropped the dot) AFTER 'A.' or 'B.' was seen
    if labels and len(labels) < 4:
        first_idx = labels[0][0]
        seen_keys = {lbl[1] for lbl in labels}
        for idx in range(first_idx + 1, len(rows_before_ans)):
            page, y, x, text = rows_before_ans[idx]
            s = text.strip()
            if s in ("A", "B", "C", "D") and s not in seen_keys:
                if (s in ("A", "C") and x < 0.11) or (s in ("B", "D") and 0.48 <= x <= 0.54):
                    labels.append((idx, s, "", page, y, x))
                    seen_keys.add(s)
        labels.sort(key=lambda t: t[0])

    if not labels:
        return {}, len(rows_before_ans)

    opt_start = labels[0][0]
    opt_rows = rows_before_ans[opt_start:]
    two_col = any(lbl[5] >= 0.40 for lbl in labels)

    rel_labels = [(idx - opt_start, k, rest, pg, y, x) for idx, k, rest, pg, y, x in labels]
    opts = {k: [] for k in ("A", "B", "C", "D")}
    for _, k, rest, _, _, _ in rel_labels:
        if rest:
            opts[k].append(rest)

    if two_col:
        cd_start = None
        for ridx, k, _, _, _, _ in rel_labels:
            if k in ("C", "D"):
                cd_start = ridx
                break
        label_indices = {ridx for ridx, *_ in rel_labels}
        for ridx, (pg, y, x, text) in enumerate(opt_rows):
            if ridx in label_indices:
                continue
            s = strip_inline_watermark(text)
            if not s:
                continue
            in_cd = cd_start is not None and ridx >= cd_start
            if not in_cd:
                key = "A" if x < 0.45 else "B"
            else:
                key = "C" if x < 0.45 else "D"
            opts[key].append(s)
    else:
        cur = None
        label_map = {ridx: k for ridx, k, *_ in rel_labels}
        for ridx, (_, _, _, text) in enumerate(opt_rows):
            if ridx in label_map:
                cur = label_map[ridx]
                continue
            s = strip_inline_watermark(text)
            if cur and s:
                opts[cur].append(s)

    parsed = {k: linestr(" ".join(v)) for k, v in opts.items() if v}
    return parsed, opt_start


def find_ans_marks(rows):
    ans = []
    for idx, (pg, y, x, text) in enumerate(rows):
        m = re.match(r"^(?:【?正确)?(?:【?答案)[】\s:：]*([A-D])(?:$|[^A-Za-z])", text.strip(), re.I)
        if m and x < 0.20:
            ans.append((idx, m.group(1).upper(), text.strip().startswith("答案")))
    return ans


def split_merged_segment(rows, num):
    """If OCR missed a 试题N header so two objective questions got merged, split them cleanly."""
    primary_ans = [
        (idx, letter)
        for idx, letter, is_primary in find_ans_marks(rows)
        if is_primary
    ]
    if len(primary_ans) <= 1:
        return [(num, rows, False)]

    split_points = [0]
    for k in range(len(primary_ans) - 1):
        a1 = primary_ans[k][0]
        a2 = primary_ans[k + 1][0]
        if a2 - a1 < 4:
            continue
        sub = rows[a1 + 1 : a2]
        blank_hit = None
        for off, (pg, y, x, text) in enumerate(sub):
            if re.match(r"^[（(]\s*第\s*[1-9]\s*空\s*[）)]", text.strip()):
                blank_hit = a1 + 1 + off
                break
        if blank_hit is not None:
            split_points.append(blank_hit)
            continue

        first_opt = None
        for off, (pg, y, x, text) in enumerate(sub):
            if re.match(r"^[A-D][.。．、:]?$", text.strip()) and (x < 0.14 or 0.44 <= x <= 0.56):
                first_opt = a1 + 1 + off
                break

        p1 = rows[a1][0]
        limit = first_opt if first_opt is not None else a2
        page_break_hit = None
        for idx in range(a1 + 1, limit):
            if rows[idx][0] > p1:
                page_break_hit = idx
                break
        if page_break_hit is not None and (first_opt is None or first_opt - page_break_hit <= 8):
            if rows[page_break_hit][2] < 0.12:
                split_points.append(page_break_hit)
                continue

        best_gap = (0.0, None)
        search_end = first_opt if first_opt is not None else a2
        for idx in range(a1 + 2, search_end):
            pg_prev, y_prev, _, _ = rows[idx - 1]
            pg_cur, y_cur, x_cur, _ = rows[idx]
            if pg_cur == pg_prev and x_cur < 0.12:
                gap = y_cur - y_prev
                if gap > best_gap[0]:
                    best_gap = (gap, idx)
        if best_gap[1] is not None and best_gap[0] >= 0.030:
            split_points.append(best_gap[1])

    if len(split_points) == 1:
        return [(num, rows, False)]

    parts = []
    for i, sp in enumerate(split_points):
        ep = split_points[i + 1] if i + 1 < len(split_points) else len(rows)
        seg_rows = rows[sp:ep]
        if seg_rows:
            parts.append((num + i, seg_rows, i > 0))
    return parts


def segments(pdf_path: Path):
    rows = []
    ocr_dir = DATA / "ocr" / pdf_path.stem
    for z in sorted(ocr_dir.glob("*.json")):
        page = int(z.stem)
        for r in cluster_visual_lines(read_json(z)):
            s = r["t"].strip()
            if is_watermark(s, r["y"]):
                continue
            rows.append((page, r["y"], r["x"], s))

    marks = []
    for i, (page, y, x, t) in enumerate(rows):
        if x > 0.115:
            continue
        m = re.match(r"^[试試][題题]\s*([0-9lIOo０-９]{1,3})(.*)$", t)
        if not m:
            continue
        n = int(m.group(1).translate(str.maketrans("lIOo", "1100")))
        if n > 200 or n < 1:
            continue
        marks.append((i, n, m.group(2).strip()))

    # Handle PDFs where '试题1' was omitted directly after '试题与解析' (e.g. 2022下半年论文)
    header_idx = next(
        (i for i, (_, _, x, t) in enumerate(rows[:20]) if x < 0.12 and t.startswith("试题与解析")),
        None,
    )
    if header_idx is not None:
        if not marks:
            if header_idx + 1 < len(rows):
                marks.append((header_idx + 1, 1, rows[header_idx + 1][3]))
        elif marks[0][1] > 1 and marks[0][0] - header_idx > 2:
            marks.insert(0, (header_idx + 1, 1, rows[header_idx + 1][3]))

    for j, (start, num, rest) in enumerate(marks):
        end = marks[j + 1][0] if j + 1 < len(marks) else len(rows)
        seg = list(rows[start:end])
        p0, y0, x0, t0 = seg[0]
        if re.match(r"^[试試][題题]\s*[0-9lIOo０-９]{1,3}", t0):
            seg[0] = (p0, y0, x0, rest)
            if not rest:
                seg = seg[1:]
        if not seg:
            continue

        next_row = rows[end] if end < len(rows) else None
        sub_parts = split_merged_segment(seg, num)
        for pi, (sub_num, r, inferred) in enumerate(sub_parts):
            ans = find_ans_marks(r)
            first_ans_idx = ans[0][0] if ans else len(r)
            parsed_opts, opt_start = parse_options_from_rows(r[:first_ans_idx])

            text = "\n".join(v[3] for v in r)
            prompt = "\n".join(v[3] for v in r[:opt_start])
            cut = r[first_ans_idx] if ans else None
            explanation = "\n".join(v[3] for v in r[first_ans_idx + 1 :]) if ans else ""

            if pi + 1 < len(sub_parts):
                after_row = sub_parts[pi + 1][1][0]
            else:
                after_row = next_row
            y_end = after_row[1] if after_row and after_row[0] == r[-1][0] else 0.956

            out = dict(
                file=str(pdf_path.relative_to(ROOT)),
                number=sub_num,
                page_start=r[0][0],
                page_end=r[-1][0],
                y_start=r[0][1],
                y_end=y_end,
                answer_pos=[cut[0], cut[1]] if cut else None,
                answers=unique(a for _, a, _ in ans),
                answer_marks=len(ans),
                parsed_options=parsed_opts,
                ocr_text=text,
                prompt_text=prompt,
                explanation=explanation,
                inferred_split=inferred,
                rows=r,
            )
            yield out


def extract_subjective_explanation(q: dict, passage: dict):
    """Split a subjective (案例分析/论文) OCR passage into question part and reference answer/analysis."""
    rows = passage["rows"]
    if not rows:
        return "", None

    # 1. Explicit answer / analysis markers
    for idx, (pg, y, x, text) in enumerate(rows):
        if idx < 1:
            continue
        s = text.strip()
        if re.match(
            r"^(?:答案[:：]\s*(?:请作答|无)|【?参考答案】?[:：]?|本题为论文题|暂无解析|参考解析[:：]?|【?解析】?[:：]?)",
            s,
        ):
            if s == "暂无解析":
                return "", [pg, y]
            tail_lines = []
            for _, _, _, lt in rows[idx:]:
                ls = lt.strip()
                if re.match(
                    r"^(?:答案[:：]\s*(?:请作答|无)|请在答题卡上作答|(?:摘要[:：])?（?0/10000字）?.*上传图片)$",
                    ls,
                ):
                    continue
                tail_lines.append(ls)
            return linestr("\n".join(tail_lines)), [pg, y]

    # 2. Detect repeated 【问题1】 (answer section repeats problem headings)
    q1_hits = [
        idx
        for idx, (_, _, x, t) in enumerate(rows)
        if x < 0.14 and re.match(r"^【?\s*问题\s*[1一]\s*[】:.：]?", t.strip())
    ]
    if len(q1_hits) >= 2:
        cut_idx = q1_hits[1]
        cut = rows[cut_idx]
        return linestr("\n".join(v[3] for v in rows[cut_idx:])), [cut[0], cut[1]]

    # 3. Match the ending of the last subquestion (or stem) in OCR rows
    targets = []
    if q.get("subquestions"):
        targets.append(q["subquestions"][-1])
    if q.get("stem"):
        targets.append(q["stem"])

    for target in targets:
        clean_t = re.sub(r"【图\d+】", "", target).strip()
        nt = norm(clean_t)
        if len(nt) < 12:
            continue
        tail_seg = nt[-36:]
        best_idx = None
        best_sc = 0.0
        for idx in range(len(rows)):
            win = norm("".join(v[3] for v in rows[max(0, idx - 2) : idx + 1]))
            if not win:
                continue
            sc = sim(tail_seg, win)
            if sc > best_sc:
                best_sc = sc
                best_idx = idx
        if best_idx is not None and best_sc >= 0.58:
            cut_idx = best_idx + 1
            last_pg = rows[best_idx][0]
            fig_idx = None
            for k in range(cut_idx, min(len(rows), cut_idx + 25)):
                if rows[k][0] != last_pg:
                    break
                if re.match(r"^[图表]\s*\d+[-—.]\d+", rows[k][3].strip()):
                    fig_idx = k
            if fig_idx is not None:
                cut_idx = fig_idx + 1
            if cut_idx < len(rows):
                cut = rows[cut_idx]
                exp_text = linestr("\n".join(v[3] for v in rows[cut_idx:]))
                if len(norm(exp_text)) >= 15:
                    return exp_text, [cut[0], cut[1]]

    return "", None


def opt_str_norm(text: str) -> str:
    return re.sub(r"\s+", "", unicodedata.normalize("NFKC", text or "").lower())


def map_option_letter_by_content(passage_opts: dict, target_opts: dict, letter: str):
    """Map an option letter from a shuffled chapter/topic PDF onto target_opts using SequenceMatcher."""
    if not letter or not passage_opts or not target_opts:
        return letter, False
    p_raw = opt_str_norm(passage_opts.get(letter, ""))
    if not p_raw:
        return letter, False

    direct_raw = opt_str_norm(target_opts.get(letter, ""))
    direct_sc = SequenceMatcher(None, p_raw, direct_raw).ratio() if direct_raw else 0.0
    if direct_sc >= 0.72:
        return letter, False

    best_k, best_sc = None, 0.0
    for k, v in target_opts.items():
        if is_placeholder_option(v):
            continue
        tv = opt_str_norm(v)
        if not tv:
            continue
        sc = SequenceMatcher(None, p_raw, tv).ratio()
        if sc > best_sc:
            best_sc, best_k = sc, k
    if best_k and best_k != letter and best_sc >= 0.78 and best_sc >= direct_sc + 0.25:
        return best_k, True
    return letter, False


def options_similarity(opts_a: dict, opts_b: dict) -> float:
    """Compare two option dicts symmetrically using SequenceMatcher (order-independent)."""
    vals_a = [opt_str_norm(v) for v in (opts_a or {}).values() if not is_placeholder_option(v)]
    vals_b = [opt_str_norm(v) for v in (opts_b or {}).values() if not is_placeholder_option(v)]
    if not vals_a or not vals_b:
        return 0.0
    hits = 0.0
    for a in vals_a:
        hits += max(SequenceMatcher(None, a, b).ratio() for b in vals_b)
    return hits / max(len(vals_a), len(vals_b))


def main():
    media = read_json(DATA / "media.json") if (DATA / "media.json").exists() else {}
    crops_meta = read_json(DATA / "crops.json") if (DATA / "crops.json").exists() else {}

    def markup(text, imgs):
        def add(m):
            src = html.unescape(m.group(1)).strip()
            path = media.get(src)
            imgs.append({"path": path, "url": src, "kind": "downloaded" if path else "missing"})
            return "【图%d】" % len(imgs)

        t = re.sub(r"""<img[^>]*?src\s*=\s*["']([^"']+)["'][^>]*>""", add, text or "", flags=re.I)
        t = re.sub(r"(?i)<(?:br\s*/?|/p|/div|/tr)>", "\n", t)
        return linestr(html.unescape(re.sub(r"</?[a-zA-Z][^<>]{0,400}>", "", t)).replace("\xa0", " "))

    catalog = read_json(DATA / "catalog.json")
    tagmap = collections.defaultdict(list)
    sources = {}
    matchers = {}
    rev = collections.defaultdict(list)
    rev_opt = collections.defaultdict(list)

    for _, c in catalog.items():
        if c["kind"] != "paper":
            for key in c["ids"]:
                tagmap[key].append((c["kind"], c["name"]))
            continue
        for no, key in enumerate(c["ids"], 1):
            f = DATA / "source" / (key + ".json")
            if not f.exists():
                continue
            q = read_json(f)
            imgs = []
            stem = markup(q["name"], imgs)
            opts = {}
            subs = []
            for a in q.get("answers") or []:
                content = markup(a["content"], imgs)
                if a["key"]:
                    opts[a["key"]] = content
                else:
                    subs.append(content)
            subj = {0: "综合知识", 1: "案例分析", 2: "论文"}.get(q["questionType"], "待核对")
            item = dict(
                id=key,
                source="软考真题",
                source_type="paper_web_ocr",
                paper=c["name"],
                number=no,
                subject=subj,
                stem=stem,
                options=opts,
                subquestions=subs,
                images=imgs,
                tags=q["tags"] or [],
                url=q["url"],
                references=[],
            )
            sources[key] = item

            stem_clean = norm(strip_blank_prefix(stem))
            sub_clean = norm(" ".join(subs))
            real_opts = [norm(v) for v in opts.values() if not is_placeholder_option(v)]
            has_placeholder_opts = bool(opts) and len(real_opts) < len(opts)
            blank = extract_blank_no(stem)
            matchers[key] = {
                "stem": stem_clean,
                "paper_stem": "",
                "sub": sub_clean,
                "real_opts": real_opts,
                "has_ph": has_placeholder_opts,
                "blank": blank,
                "paper_blank": None,
                "paper_answer": None,
                "subj": subj,
            }

            idx_text = stem_clean[:140] or sub_clean[:140]
            for g in grams(idx_text):
                rev[g].append(key)
            for ov in real_opts:
                if len(ov) >= 4:
                    for g in grams(ov[:40]):
                        rev_opt[g].append(key)

    for key, it in sources.items():
        for kind, field in [("chapter", "chapters"), ("topic", "topics")]:
            it[field] = unique(name for k, name in tagmap[key] if k == kind)

    pdf_files = sorted((ROOT / "output/pdf").rglob("*.pdf"))

    def pkey(p: Path) -> str:
        return norm(p.stem.replace("系统架构设计师-", "").split("-试卷与答案解析")[0])

    papers = {norm(c["name"]): c["ids"] for c in catalog.values() if c["kind"] == "paper"}

    def label_from_pdf(p: Path):
        parent = p.parent.name
        clean_name = re.sub(r"^\d+-", "", p.stem)
        if parent == "章节练习":
            return "chapter", clean_name
        if parent == "知识点":
            return "topic", clean_name
        return None, None

    def score_candidate(key, prompt_norm, all_norm, full_norm, seg_blank, use_paper_meta=False):
        m = matchers[key]
        stem_clean = m["stem"]
        paper_stem = m["paper_stem"]
        sub_clean = m["sub"]
        real_opts = m["real_opts"]
        has_ph = m["has_ph"]
        q_blank = m["paper_blank"] if (use_paper_meta and m["paper_blank"] is not None) else m["blank"]
        subj = m["subj"]

        blank_bonus = 0.0
        if seg_blank is not None and q_blank is not None:
            if seg_blank == q_blank:
                blank_bonus = 0.08
            else:
                blank_bonus = -0.35

        if subj != "综合知识":
            head = stem_clean[:160]
            tail = stem_clean[-120:] if len(stem_clean) > 200 else ""
            s_head = sim(head, full_norm[: max(500, len(head) * 3)]) if head else 0.0
            s_tail = sim(tail, full_norm) if tail else s_head
            s_sub = sim(sub_clean[:180], full_norm) if sub_clean else s_head
            return max(s_head, s_head * 0.55 + s_tail * 0.25 + s_sub * 0.20), 0.0, s_head

        stem_s = sim(stem_clean[:240], prompt_norm[: max(270, len(stem_clean) + 20)]) if stem_clean else 0.0
        if paper_stem and prompt_norm:
            ps_sim = sim(paper_stem[:240], prompt_norm[: max(270, len(paper_stem) + 20)])
            stem_s = max(stem_s, ps_sim)
        if stem_clean and prompt_norm and len(prompt_norm) >= 16:
            rev_s = sim(prompt_norm[:180], stem_clean)
            stem_s = max(stem_s, rev_s * 0.85)

        opt_s = 0.0
        if real_opts:
            opt_s = sum(sim(ov, all_norm) for ov in real_opts) / len(real_opts)

        if not stem_clean and not paper_stem:
            comb = opt_s * 0.85
        elif real_opts and not has_ph:
            comb = stem_s * 0.62 + opt_s * 0.38
        elif has_ph:
            comb = stem_s * 0.88 + (opt_s * 0.12 if real_opts else 0.0)
        else:
            comb = stem_s

        return comb + blank_bonus, opt_s, stem_s

    paper_pdfs = [f for f in pdf_files if pkey(f) in papers]
    other_pdfs = [f for f in pdf_files if pkey(f) not in papers]

    refs = []
    unmapped = []
    seen_ref_ids = set()

    def make_ref_id(f: Path, page_start: int, num: int) -> str:
        base = "%s-%03d-%03d" % (f.stem, page_start, num)
        cand = base
        suffix = 2
        while cand in seen_ref_ids:
            cand = f"{base}-{suffix}"
            suffix += 1
        seen_ref_ids.add(cand)
        return cand

    # ---------------- PASS 1: Canonical Paper PDFs (1-to-1 aligned) ----------------
    for f in paper_pdfs:
        ids = papers[pkey(f)]
        chunks = list(segments(f))
        used_in_paper = set()

        for s in chunks:
            num = s["number"]
            prompt_norm = norm(strip_blank_prefix(s["prompt_text"]))
            all_pre_ans = s["ocr_text"].split("答案：")[0]
            all_norm = norm(all_pre_ans)
            full_norm = norm(s["ocr_text"])
            seg_blank = extract_blank_no(s["prompt_text"]) or extract_blank_no(s["explanation"])

            matched = None
            hinted = ids[num - 1] if 0 < num <= len(ids) and ids[num - 1] in sources else None
            if hinted and hinted not in used_in_paper:
                hs, h_opt, h_stem = score_candidate(hinted, prompt_norm, all_norm, full_norm, seg_blank)
                hm = matchers[hinted]
                # Also check explanation text when OCR watermark obscured the stem (e.g. 2023 #48)
                exp_stem_s = sim(hm["stem"][:140], norm(s["explanation"])) if hm["stem"] and s["explanation"] else 0.0
                if (
                    hs >= 0.50
                    or (len(hm["real_opts"]) >= 2 and h_opt >= 0.72)
                    or (hm["has_ph"] and h_stem >= 0.42 and (seg_blank is None or hm["blank"] is None or seg_blank == hm["blank"]))
                    or (len(hm["real_opts"]) >= 2 and h_opt >= 0.48 and h_stem >= 0.15)
                    or (len(hm["real_opts"]) == 4 and sum(1 for ov in hm["real_opts"] if sim(ov, all_norm) >= 0.85) >= 2)
                    or (exp_stem_s >= 0.65 and h_opt >= 0.45)
                ):
                    eff = max(
                        hs,
                        h_opt * 0.92 if len(hm["real_opts"]) >= 2 and h_opt >= 0.75 else hs,
                        exp_stem_s * 0.88 if exp_stem_s >= 0.65 and h_opt >= 0.45 else 0.0,
                    )
                    matched = (min(1.0, max(0.0, eff)), hinted)
                    used_in_paper.add(hinted)

            if not matched:
                cands = []
                for k in ids:
                    if k in sources and k not in used_in_paper:
                        sc, os_, ss_ = score_candidate(k, prompt_norm, all_norm, full_norm, seg_blank)
                        cands.append((sc, os_, ss_, k))
                cands.sort(reverse=True)
                if cands and cands[0][0] >= 0.72:
                    matched = (min(1.0, cands[0][0]), cands[0][3])
                    used_in_paper.add(cands[0][3])

            s["ref_id"] = make_ref_id(f, s["page_start"], num)
            s["match_score"] = round(matched[0], 3) if matched else 0.0
            s["question_id"] = matched[1] if matched else None
            s["is_paper"] = True
            refs.append(s)

            if matched:
                qid = matched[1]
                sources[qid]["references"].append(s)
                # Enrich matchers with paper PDF's rewritten stem, actual blank, options, & answer
                m = matchers[qid]
                if prompt_norm:
                    m["paper_stem"] = prompt_norm
                    for g in grams(prompt_norm[:140]):
                        rev[g].append(qid)
                if seg_blank is not None:
                    m["paper_blank"] = seg_blank
                if len(s["answers"]) == 1:
                    m["paper_answer"] = s["answers"][0]
                # Backfill placeholder options (e.g. 2021 #8) into matchers so Pass 2 matches them cleanly
                if m["has_ph"] and not m["real_opts"] and len(s["parsed_options"]) >= 2:
                    new_opts = [norm(v) for v in s["parsed_options"].values() if norm(v)]
                    if new_opts:
                        m["real_opts"] = new_opts
                        m["has_ph"] = False
                        for ov in new_opts:
                            if len(ov) >= 4:
                                for g in grams(ov[:40]):
                                    rev_opt[g].append(qid)
            else:
                unmapped.append(s)

    # ---------------- PASS 2: Chapter & Topic PDFs ----------------
    for f in other_pdfs:
        chunks = list(segments(f))
        for s in chunks:
            num = s["number"]
            prompt_norm = norm(strip_blank_prefix(s["prompt_text"]))
            all_pre_ans = s["ocr_text"].split("答案：")[0]
            all_norm = norm(all_pre_ans)
            full_norm = norm(s["ocr_text"])
            seg_blank = extract_blank_no(s["prompt_text"]) or extract_blank_no(s["explanation"])

            cnt = collections.Counter()
            for g in grams(prompt_norm[:140]):
                if len(rev[g]) < 120:
                    cnt.update(rev[g])
            for ov in s["parsed_options"].values():
                nov = norm(ov)
                if len(nov) >= 4:
                    for g in grams(nov[:40]):
                        if len(rev_opt[g]) < 80:
                            cnt.update(rev_opt[g])

            keys = {k for k, _ in cnt.most_common(20)}
            cands = []
            for k in keys:
                sc, os_, ss_ = score_candidate(
                    k, prompt_norm, all_norm, full_norm, seg_blank, use_paper_meta=True
                )
                cands.append((sc, os_, ss_, k))
            cands.sort(reverse=True)

            matched = None
            if cands:
                sc, os_, ss_, best = cands[0]
                runner_sc, runner_os, runner_ss, runner_k = cands[1] if len(cands) > 1 else (0.0, 0.0, 0.0, None)

                # Check for multi-blank siblings in the SAME paper sharing identical stems
                same_paper_siblings = []
                if sc >= 0.74:
                    best_paper = sources[best]["paper"]
                    best_stem = matchers[best]["stem"]
                    for c_sc, c_os, c_ss, c_k in cands:
                        if c_sc >= sc - 0.14 and sources[c_k]["paper"] == best_paper:
                            c_stem = matchers[c_k]["stem"]
                            if best_stem and c_stem and sim(best_stem[:140], c_stem[:140]) >= 0.85:
                                same_paper_siblings.append((c_sc, c_os, c_ss, c_k))

                if len(same_paper_siblings) >= 2:
                    # Multiple blanks of the same question tied! Disambiguate cleanly:
                    # 1. Option similarity clearly picks one blank
                    by_opt = sorted(same_paper_siblings, key=lambda t: t[1], reverse=True)
                    if by_opt[0][1] >= 0.72 and by_opt[0][1] - by_opt[1][1] >= 0.14:
                        matched = (min(1.0, by_opt[0][0]), by_opt[0][3])
                    else:
                        # 2. Identical stems AND identical options (like 2019 #35/#36/#37):
                        #    Check blank index aligned with canonical paper blank, then answer
                        sibs = sorted(same_paper_siblings, key=lambda t: sources[t[3]]["number"])
                        # Assign 1-based blank positions across the siblings (handles 2019 missing 第1空)
                        chosen = None
                        if seg_blank is not None and 1 <= seg_blank <= len(sibs):
                            cand_sib = sibs[seg_blank - 1]
                            cand_pa = matchers[cand_sib[3]]["paper_answer"]
                            # Confirm if passage answer agrees with sibling's paper answer
                            if not s["answers"] or not cand_pa or s["answers"] == [cand_pa]:
                                chosen = cand_sib
                        if chosen is None and len(s["answers"]) == 1:
                            ans_matches = [t for t in sibs if matchers[t[3]]["paper_answer"] == s["answers"][0]]
                            if len(ans_matches) == 1:
                                chosen = ans_matches[0]
                        if chosen is not None:
                            matched = (min(1.0, chosen[0]), chosen[3])
                elif sc >= 0.76 and sc - runner_sc >= 0.065:
                    matched = (min(1.0, sc), best)
                elif os_ >= 0.88 and ss_ >= 0.40 and sc - runner_sc >= 0.08:
                    matched = (min(1.0, max(sc, os_ * 0.90)), best)

            s["ref_id"] = make_ref_id(f, s["page_start"], num)
            s["match_score"] = round(matched[0], 3) if matched else 0.0
            s["question_id"] = matched[1] if matched else None
            s["is_paper"] = False
            refs.append(s)

            if matched:
                sources[matched[1]]["references"].append(s)
            else:
                unmapped.append(s)

    # ---------------- Finalize the 1,348 Paper Questions ----------------
    for q in sources.values():
        notes = []
        qrefs = q["references"]
        qrefs.sort(key=lambda v: (v["is_paper"], v["match_score"], v["answer_marks"]), reverse=True)
        q["answer"] = None
        q["explanation"] = ""
        q["answer_source"] = None
        q["paper_match"] = bool(any(r["is_paper"] for r in qrefs))

        if not q["stem"] and qrefs:
            best_stem = linestr(qrefs[0].get("prompt_text", ""))
            if best_stem:
                q["stem"] = best_stem
                notes.append("题干由PDF补全")

        if q["subject"] == "综合知识" and q["options"] and all(
            v in ("暂缺", "选项暂缺", "缺", "无") for v in q["options"].values()
        ):
            if qrefs and len(qrefs[0].get("parsed_options") or {}) >= 2:
                q["options"] = qrefs[0]["parsed_options"]
                notes.append("选项由PDF补全")

        if not qrefs:
            notes.append("未定位原页")
        elif not q["paper_match"]:
            notes.append("仅匹配到章节或知识点")

        if q["subject"] == "综合知识":
            if len(q["options"]) != 4:
                notes.append("选项异常")

            paper_good = [r for r in qrefs if r["is_paper"] and r["answers"] and r["match_score"] >= 0.50]
            other_good = [r for r in qrefs if not r["is_paper"] and r["answers"] and r["match_score"] >= 0.72]
            good = paper_good + other_good
            paper_ans_set = {a for r in paper_good for a in r["answers"]}

            canon_answers = []
            for r in good:
                r["option_order_shuffled"] = False
                eff_letters = []
                for ans_letter in r["answers"]:
                    # Only check option-letter remapping if a chapter/topic PDF disagrees with paper PDF
                    if (
                        not r["is_paper"]
                        and paper_ans_set
                        and ans_letter not in paper_ans_set
                        and r.get("parsed_options")
                    ):
                        mapped_l, shuffled = map_option_letter_by_content(
                            r["parsed_options"], q["options"], ans_letter
                        )
                        if shuffled:
                            r["option_order_shuffled"] = True
                        eff_letters.append(mapped_l)
                    else:
                        eff_letters.append(ans_letter)
                r["canonical_answers"] = unique(eff_letters)
                canon_answers.extend(r["canonical_answers"])

            all_answers = unique(canon_answers)
            if len(all_answers) == 1:
                best = good[0]
                q["answer"] = all_answers[0]
                q["explanation"] = linestr(best["explanation"])
                q["answer_source"] = best["ref_id"]
                if not q["explanation"]:
                    notes.append("解析缺失")
            elif len(all_answers) > 1:
                notes.append("答案冲突")
            else:
                notes.append("缺可靠答案")
        else:
            if qrefs:
                best = qrefs[0]
                exp, cut_pos = extract_subjective_explanation(q, best)
                if cut_pos and not best.get("answer_pos"):
                    best["answer_pos"] = cut_pos
                if exp:
                    q["explanation"] = exp
                    q["answer_source"] = best["ref_id"]
                else:
                    notes.append("主观题暂无解析")
            else:
                notes.append("主观题对照原文")

        q_crops = crops_meta.get(q["id"], [])
        q["crop_images"] = q_crops

        missing_imgs = [im for im in q["images"] if not im["path"]]
        if missing_imgs and not q_crops:
            notes.append("图表请对照原页")

        if not q["stem"]:
            notes.append("题干待核对")

        q["review_flags"] = notes
        if notes:
            q["status"] = "needs_review"
        elif q["subject"] != "综合知识":
            q["status"] = "subjective_ocr"
        else:
            q["status"] = "ocr_consistent"

        q["fingerprint"] = hashlib.sha256(
            dump_json(
                [norm(q["stem"]), q["options"], q["subquestions"], [im["url"] for im in q["images"]]]
            ).encode()
        ).hexdigest()

    # ---------------- Extract & Deduplicate Brand-New PDF-Only Supplement Questions ----------------
    supp_groups = []
    for s in unmapped:
        if s["is_paper"]:
            continue
        p_txt = linestr(strip_inline_watermark(s.get("prompt_text", "")))
        p_norm = norm(strip_blank_prefix(p_txt))
        opts = s.get("parsed_options") or {}
        ans = s.get("answers") or []

        if not p_norm or len(p_norm) < 8 or p_norm in ("本章不考", "本章不考本章不考"):
            continue
        if not ans or len(opts) < 2:
            continue

        # Check against BOTH web stems and paper PDF rewritten stems so no paper question duplicates
        cnt = collections.Counter()
        for g in grams(p_norm[:140]):
            if len(rev[g]) < 120:
                cnt.update(rev[g])
        for ov in opts.values():
            nov = norm(ov)
            if len(nov) >= 4:
                for g in grams(nov[:40]):
                    if len(rev_opt[g]) < 80:
                        cnt.update(rev_opt[g])

        is_dup_of_paper = False
        all_pre = norm(s["ocr_text"].split("答案：")[0])
        seg_blank = extract_blank_no(p_txt)
        for k, _ in cnt.most_common(12):
            sc, os_, ss_ = score_candidate(k, p_norm, all_pre, norm(s["ocr_text"]), seg_blank, use_paper_meta=True)
            if ss_ >= 0.72 or (os_ >= 0.78 and ss_ >= 0.45):
                is_dup_of_paper = True
                break
        if is_dup_of_paper:
            continue

        # Deduplicate supplements: require BOTH stem match AND option match (never merge different blanks!)
        merged_group = None
        for grp in supp_groups:
            stem_same = sim(p_norm[:160], grp["_norm"][:160]) >= 0.80
            if not stem_same:
                continue
            opt_same = options_similarity(opts, grp["_opts"]) >= 0.55
            b1, b2 = seg_blank, grp["_blank"]
            blank_ok = b1 is None or b2 is None or b1 == b2
            if opt_same and blank_ok:
                merged_group = grp
                break

        kind, lbl = label_from_pdf(ROOT / s["file"])
        if merged_group is not None:
            merged_group["passages"].append(s)
            if kind == "chapter" and lbl:
                merged_group["chapters"].append(lbl)
            elif kind == "topic" and lbl:
                merged_group["topics"].append(lbl)
        else:
            supp_groups.append(
                {
                    "_norm": p_norm,
                    "_opts": opts,
                    "_blank": seg_blank,
                    "passages": [s],
                    "chapters": [lbl] if kind == "chapter" and lbl else [],
                    "topics": [lbl] if kind == "topic" and lbl else [],
                }
            )

    supplements = {}
    for idx, grp in enumerate(supp_groups, 1):
        grp["passages"].sort(
            key=lambda r: (
                len(r.get("parsed_options") or {}),
                len(r.get("explanation") or ""),
                len(r.get("prompt_text") or ""),
            ),
            reverse=True,
        )
        best = grp["passages"][0]
        stem = linestr(strip_inline_watermark(best["prompt_text"]))
        opts = best["parsed_options"]
        exp = linestr(best["explanation"])
        qid = "pdf_" + hashlib.sha256((norm(stem) + "|" + dump_json(opts)).encode()).hexdigest()[:16]

        base_ans = set(best["answers"])
        canon = []
        for r in grp["passages"]:
            r["question_id"] = qid
            r["match_score"] = 1.0 if r is best else 0.9
            r["option_order_shuffled"] = False
            for a in r["answers"]:
                if r is not best and base_ans and a not in base_ans:
                    ml, sh = map_option_letter_by_content(r.get("parsed_options") or {}, opts, a)
                    r["option_order_shuffled"] = sh
                    canon.append(ml)
                else:
                    canon.append(a)
        all_ans = unique(canon)
        flags = []
        answer = None
        if len(all_ans) == 1:
            answer = all_ans[0]
        elif len(all_ans) > 1:
            flags.append("答案冲突")
        else:
            flags.append("缺可靠答案")
        if len(opts) != 4:
            flags.append("选项待核对")

        q_crops = crops_meta.get(qid, [])
        src_label = (grp["chapters"] + grp["topics"] or [Path(best["file"]).stem])[0]
        item = dict(
            id=qid,
            source="软考真题",
            source_type="pdf_supplement",
            paper="章节/知识点补充题 · " + src_label,
            number=idx,
            subject="综合知识",
            stem=stem,
            options=opts,
            subquestions=[],
            answer=answer,
            explanation=exp,
            status="needs_review" if flags else "pdf_supplement",
            review_flags=flags,
            images=[],
            crop_images=q_crops,
            chapters=unique(grp["chapters"]),
            topics=unique(grp["topics"]),
            tags=[],
            url=None,
            paper_match=False,
            answer_source=best["ref_id"] if answer else None,
            fingerprint=hashlib.sha256(dump_json([norm(stem), opts, [], []]).encode()).hexdigest(),
            references=grp["passages"],
        )
        supplements[qid] = item

    all_questions = list(sources.values()) + list(supplements.values())

    # ---------------- PASS 3: Merge Curated Open-Source Exams & Mocks ----------------
    open_bank_path = DATA / "open_sources" / "open_bank.json"
    open_added_recall = []
    open_added_mock = []
    backfilled_subjective = 0

    if open_bank_path.exists():
        open_items = read_json(open_bank_path)

        # Build fast lookup over existing 软考真题 questions (paper_web_ocr + pdf_supplement)
        existing_obj = []
        existing_subj_by_key = collections.defaultdict(list)
        for q in all_questions:
            p_key = norm(q["paper"])
            if q["subject"] == "综合知识":
                existing_obj.append(
                    (
                        q,
                        p_key,
                        norm(strip_blank_prefix(q["stem"])),
                        q.get("options") or {},
                        extract_blank_no(q["stem"]),
                    )
                )
            else:
                existing_subj_by_key[(p_key, q["subject"])].append(q)

        # Also index objective questions by 3-grams of stem for fast candidate lookup
        ex_rev = collections.defaultdict(list)
        for idx_e, (_, _, es, _, _) in enumerate(existing_obj):
            for g in grams(es[:160]):
                ex_rev[g].append(idx_e)

        def extract_essay_topic(text: str) -> str:
            t = strip_blank_prefix(text or "")
            first_line = t.splitlines()[0] if t else ""
            first_line = re.sub(r"^(?:\d+\.\d+\.?\s*)?(?:试题|论文)\s*[一二三四1-4][：:.、\s]*", "", first_line).strip()
            m_around = re.search(r"围绕[「“\"']?(?:论)?([^\n」”\"'，。：:（(]{3,28})", t)
            m_first = re.search(r"论[「“\"']?([^\n」”\"'，。：:（(]{3,28})", first_line)
            m_any = re.search(r"论[「“\"']?([^\n」”\"'，。：:（(]{3,28})", t)
            raw = (m_first or m_around or m_any).group(1) if (m_first or m_around or m_any) else first_line[:24]
            raw = re.sub(r"(?:设计方法|的设计与实践|的设计与应用|及?其应用|及应用|应用与实践|方法|技术|技巧)$", "", raw.strip())
            return norm(raw)

        def match_existing_subjective(item):
            p_key = norm(item["paper"])
            cands = existing_subj_by_key.get((p_key, item["subject"]), [])
            if not cands:
                return None

            if item["subject"] == "论文":
                it_topic = extract_essay_topic(item.get("title") or item["stem"])
                if not it_topic:
                    return None
                best_q, best_sc = None, 0.0
                for q in cands:
                    q_topic = extract_essay_topic(q["stem"] + "\n" + "\n".join(q.get("subquestions") or []))
                    if not q_topic:
                        continue
                    sc = max(
                        SequenceMatcher(None, it_topic, q_topic).ratio(),
                        sim(it_topic, q_topic),
                        sim(q_topic, it_topic),
                    )
                    if it_topic in q_topic or q_topic in it_topic:
                        sc = max(sc, 0.90)
                    if sc > best_sc:
                        best_sc, best_q = sc, q
                return best_q if best_sc >= 0.55 else None

            # Case analysis matching
            it_full = norm((item.get("title") or "") + " " + item["stem"] + " " + (item.get("explanation") or ""))
            best_q, best_sc = None, 0.0
            for q in cands:
                q_full = norm(q["stem"] + " " + " ".join(q.get("subquestions") or []) + " " + (q.get("explanation") or ""))
                sc = max(
                    sim(it_full[:180], q_full[:400]),
                    sim(q_full[:180], it_full[:400]),
                )
                for kw_pair in [
                    ("redis", "主从复制"),
                    ("解释器", "模型平台"),
                    ("解释器", "大模型训练平台"),
                    ("知识图谱", "问答"),
                    ("区块链", "区块链"),
                ]:
                    if all(k in it_full for k in kw_pair) and all(k in q_full for k in kw_pair):
                        sc = max(sc, 0.85)
                if "解释器" in it_full and "解释器" in q_full and ("模型" in it_full and "模型" in q_full):
                    sc = max(sc, 0.85)
                if sc > best_sc:
                    best_sc, best_q = sc, q
            return best_q if best_sc >= 0.50 else None

        def is_dup_existing_obj(item) -> bool:
            p_key = norm(item["paper"])
            st_norm = norm(strip_blank_prefix(item["stem"]))
            it_opts = item.get("options") or {}
            it_blank = extract_blank_no(item["stem"])
            cnt = collections.Counter()
            for g in grams(st_norm[:160]):
                if len(ex_rev[g]) < 150:
                    cnt.update(ex_rev[g])
            cand_indices = {idx for idx, _ in cnt.most_common(20)}
            for idx_e, (_, ek, _, _, _) in enumerate(existing_obj):
                if ek == p_key:
                    cand_indices.add(idx_e)

            for idx_e in cand_indices:
                eq, ek, es, eopts, eblank = existing_obj[idx_e]
                s_sim = max(sim(st_norm[:200], es[:240]), sim(es[:200], st_norm[:240]))
                o_sim = options_similarity(it_opts, eopts)
                blank_conflict = (
                    it_blank is not None and eblank is not None and it_blank != eblank
                )
                if blank_conflict and o_sim < 0.85:
                    continue
                if s_sim >= 0.72 and (o_sim >= 0.55 or (it_blank == eblank and s_sim >= 0.85)):
                    return True
                # Same exam session: catch paraphrased community recalls sharing identical/near-identical options
                if ek == p_key and ((o_sim >= 0.80 and s_sim >= 0.16) or (o_sim >= 0.58 and s_sim >= 0.42)):
                    return True
                if o_sim >= 0.90 and s_sim >= 0.50:
                    return True
            return False

        # Track max question number per paper for clean sequential numbering of appended recall items
        max_num_by_paper = collections.defaultdict(int)
        for q in all_questions:
            pk = norm(q["paper"])
            if q["number"] > max_num_by_paper[pk]:
                max_num_by_paper[pk] = q["number"]

        for it in open_items:
            st = it["source_type"]
            if st == "open_exam_recall":
                if it["subject"] == "综合知识":
                    if is_dup_existing_obj(it):
                        continue
                else:
                    matched_q = match_existing_subjective(it)
                    if matched_q is not None:
                        # Backfill missing explanation on existing 软考真题 subjective question
                        if not matched_q.get("explanation") and it.get("explanation"):
                            matched_q["explanation"] = (
                                f"[补充参考解析 · 来源 {it['source']}]\n\n" + it["explanation"]
                            )
                            matched_q["answer_source"] = it["id"]
                            matched_q["review_flags"] = [
                                fl for fl in matched_q["review_flags"] if fl != "主观题暂无解析"
                            ]
                            if not matched_q["review_flags"]:
                                matched_q["status"] = "subjective_ocr"
                            backfilled_subjective += 1
                        continue

                pk = norm(it["paper"])
                max_num_by_paper[pk] += 1
                num = max_num_by_paper[pk]
                flags = [f for f in (it.get("review_flags") or []) if f != "开源回忆版"]
                if not it.get("answer") and it["subject"] == "综合知识" and "缺可靠答案" not in flags:
                    flags.append("缺可靠答案")
                if it["subject"] != "综合知识" and not it.get("explanation") and "回忆版内容较简略" not in flags:
                    flags.append("回忆版内容较简略")

                rec = dict(
                    id=it["id"],
                    source=it["source"],
                    source_type="open_exam_recall",
                    paper=it["paper"],
                    number=num,
                    subject=it["subject"],
                    stem=it["stem"],
                    options=it.get("options") or {},
                    subquestions=it.get("subquestions") or [],
                    answer=it.get("answer"),
                    explanation=it.get("explanation") or "",
                    status="needs_review" if flags else "open_recall",
                    review_flags=flags,
                    images=[],
                    crop_images=[],
                    chapters=[],
                    topics=[],
                    tags=[it.get("term", ""), "近年真题回忆版"],
                    url=None,
                    paper_match=False,
                    answer_source=it["source_file"],
                    fingerprint=hashlib.sha256(
                        dump_json([norm(it["stem"]), it.get("options") or {}, it.get("subquestions") or [], []]).encode()
                    ).hexdigest(),
                    references=[],
                )
                open_added_recall.append(rec)
                # Add to existing_obj index so duplicate recalls inside same open file also dedup
                if rec["subject"] == "综合知识":
                    idx_new = len(existing_obj)
                    ns = norm(strip_blank_prefix(rec["stem"]))
                    existing_obj.append((rec, pk, ns, rec["options"], extract_blank_no(rec["stem"])))
                    for g in grams(ns[:160]):
                        ex_rev[g].append(idx_new)

            elif st == "open_mock":
                flags = list(it.get("review_flags") or [])
                rec = dict(
                    id=it["id"],
                    source=it["source"],
                    source_type="open_mock",
                    paper=it["paper"],
                    number=it["number"],
                    subject=it["subject"],
                    stem=it["stem"],
                    options=it.get("options") or {},
                    subquestions=it.get("subquestions") or [],
                    answer=it.get("answer"),
                    explanation=it.get("explanation") or "",
                    status="needs_review" if flags else "open_mock",
                    review_flags=flags,
                    images=[],
                    crop_images=[],
                    chapters=[],
                    topics=[],
                    tags=[it.get("term", ""), "2026全真模拟卷"],
                    url=None,
                    paper_match=False,
                    answer_source=it["source_file"],
                    fingerprint=hashlib.sha256(
                        dump_json([norm(it["stem"]), it.get("options") or {}, it.get("subquestions") or [], []]).encode()
                    ).hexdigest(),
                    references=[],
                )
                open_added_mock.append(rec)

        all_questions.extend(open_added_recall)
        all_questions.extend(open_added_mock)

    for q in all_questions:
        q["references"] = [
            {
                "ref_id": r["ref_id"],
                "file": r["file"],
                "page_start": r["page_start"],
                "page_end": r["page_end"],
                "number": r["number"],
                "answers": r["answers"],
                "match_score": r["match_score"],
                "option_order_shuffled": bool(r.get("option_order_shuffled")),
            }
            for r in q["references"]
        ]

    for r in refs:
        r.pop("rows", None)
        r.pop("prompt_text", None)

    def write_jsonl(name: str, seq):
        with (OUT / name).open("w", encoding="utf-8") as stream:
            for el in seq:
                stream.write(dump_json(el) + "\n")

    write_jsonl("questions.jsonl", all_questions)
    write_jsonl("passages.jsonl", refs)

    db = OUT / "build.sqlite"
    if db.exists():
        db.unlink()
    cx = sqlite3.connect(db)
    cx.executescript(
        """
        CREATE TABLE questions(
            id TEXT PRIMARY KEY,
            source TEXT,
            source_type TEXT,
            paper TEXT,
            number INTEGER,
            subject TEXT,
            stem TEXT,
            options TEXT,
            subquestions TEXT,
            answer TEXT,
            explanation TEXT,
            status TEXT,
            review_flags TEXT,
            images TEXT,
            crop_images TEXT,
            url TEXT,
            fingerprint TEXT,
            answer_source TEXT
        );
        CREATE TABLE passages(
            ref_id TEXT PRIMARY KEY,
            question_id TEXT REFERENCES questions(id),
            file TEXT,
            number INTEGER,
            page_start INTEGER,
            page_end INTEGER,
            y_start REAL,
            y_end REAL,
            answer_pos TEXT,
            answers TEXT,
            parsed_options TEXT,
            ocr_text TEXT,
            match_score REAL
        );
        CREATE TABLE labels(
            question_id TEXT REFERENCES questions(id),
            kind TEXT,
            value TEXT,
            PRIMARY KEY(question_id, kind, value)
        );
        CREATE INDEX passage_question ON passages(question_id);
        CREATE INDEX question_paper ON questions(paper, number);
        CREATE INDEX question_subject ON questions(subject, status);
        CREATE INDEX by_label ON labels(kind, value);
        CREATE INDEX by_fp ON questions(fingerprint);
        CREATE VIEW real_exams AS SELECT * FROM questions WHERE source_type IN ('paper_web_ocr', 'pdf_supplement', 'open_exam_recall');
        CREATE VIEW mocks AS SELECT * FROM questions WHERE source_type='open_mock';
        CREATE VIEW review AS SELECT * FROM questions WHERE status='needs_review';
        CREATE VIEW supplements AS SELECT * FROM questions WHERE source_type='pdf_supplement';
        CREATE VIEW ready_objective AS SELECT * FROM questions WHERE subject='综合知识' AND answer IS NOT NULL AND status IN ('ocr_consistent', 'pdf_supplement', 'open_recall');
        CREATE VIEW ready_objective_with_mocks AS SELECT * FROM questions WHERE subject='综合知识' AND answer IS NOT NULL AND status IN ('ocr_consistent', 'pdf_supplement', 'open_recall', 'open_mock');
        CREATE VIEW unmatched AS SELECT * FROM passages WHERE question_id IS NULL;
        """
    )

    for table, items in [("questions", all_questions), ("passages", refs)]:
        names = [r[1] for r in cx.execute(f"PRAGMA table_info({table})")]

        def to_val(x):
            return dump_json(x) if isinstance(x, (list, dict)) else x

        cx.executemany(
            f"INSERT INTO {table} VALUES ({','.join('?' for _ in names)})",
            ([to_val(v.get(k)) for k in names] for v in items),
        )

    for q in all_questions:
        for kind in ("chapters", "topics", "tags"):
            for label in q.get(kind) or []:
                if isinstance(label, str) and label.strip():
                    cx.execute(
                        "INSERT OR IGNORE INTO labels VALUES(?,?,?)",
                        (q["id"], kind, label.strip()),
                    )

    cx.commit()
    assert cx.execute("PRAGMA integrity_check").fetchone()[0] == "ok"
    assert not cx.execute("PRAGMA foreign_key_check").fetchall()
    cx.close()
    db.replace(OUT / "archprep.sqlite")

    still_unmapped = [r for r in refs if r["question_id"] is None]
    real_qs = [q for q in all_questions if q["source_type"] != "open_mock"]
    mock_qs = [q for q in all_questions if q["source_type"] == "open_mock"]
    stats = dict(
        questions=len(all_questions),
        real_and_recall_questions=len(real_qs),
        mock_questions=len(mock_qs),
        by_source_type=dict(collections.Counter(q["source_type"] for q in all_questions)),
        paper_questions=len(sources),
        pdf_supplements=len(supplements),
        open_exam_recalls_added=len(open_added_recall),
        open_mocks_added=len(open_added_mock),
        backfilled_subjective_explanations=backfilled_subjective,
        subjects=dict(collections.Counter(q["subject"] for q in all_questions)),
        real_subjects=dict(collections.Counter(q["subject"] for q in real_qs)),
        objective_with_answer=sum(
            1 for q in all_questions if q["subject"] == "综合知识" and q["answer"]
        ),
        objective_total=sum(1 for q in all_questions if q["subject"] == "综合知识"),
        subjective_with_explanation=sum(
            1 for q in all_questions if q["subject"] != "综合知识" and q["explanation"]
        ),
        subjective_total=sum(1 for q in all_questions if q["subject"] != "综合知识"),
        explanations=sum(1 for q in all_questions if q["explanation"]),
        with_crops=sum(1 for q in all_questions if q["crop_images"]),
        flags=dict(collections.Counter(n for q in all_questions for n in q["review_flags"])),
        status=dict(collections.Counter(q["status"] for q in all_questions)),
        passages=len(refs),
        unmapped_passages=len(still_unmapped),
        unmapped_paper_passages=sum(1 for r in still_unmapped if r["is_paper"]),
        pages=len(list((DATA / "ocr").glob("*/*.json"))),
        files=len(pdf_files),
        distinct=len(set(q["fingerprint"] for q in all_questions)),
    )
    print(json.dumps(stats, ensure_ascii=False, indent=2))
    (OUT / "stats.json").write_text(json.dumps(stats, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
