"""Crop local PDF question regions (strictly above the answer) for questions with missing images.

Uses pypdfium2 + Pillow. Outputs crisp PNGs into ArchPrep/data/assets/crops/ and writes ArchPrep/data/crops.json.
"""
import json
import re
from pathlib import Path
from PIL import Image, ImageChops
import pypdfium2 as pdfium

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "data"
BANK = DATA / "bank"
CROPS_DIR = DATA / "assets" / "crops"
CROPS_DIR.mkdir(parents=True, exist_ok=True)


def trim_vertical_whitespace(im: Image.Image, pad: int = 18) -> Image.Image:
    """Trim pure-white top/bottom margins while preserving clean horizontal width and padding."""
    bg = Image.new(im.mode, im.size, (255, 255, 255))
    diff = ImageChops.difference(im, bg).convert("L")
    # Treat near-white (>= 248) as background so faint anti-aliasing doesn't keep huge empty margins
    mask = diff.point(lambda p: 255 if p > 8 else 0)
    bbox = mask.getbbox()
    if not bbox:
        return im
    top = max(0, bbox[1] - pad)
    bottom = min(im.height, bbox[3] + pad)
    return im.crop((0, top, im.width, bottom))


def is_essentially_blank(im: Image.Image) -> bool:
    gray = im.convert("L")
    # Count non-white pixels (< 235)
    hist = gray.histogram()
    dark = sum(hist[:235])
    return dark < 120


def main():
    qs = [json.loads(line) for line in (BANK / "questions.jsonl").open(encoding="utf-8")]
    ps = {
        p["ref_id"]: p
        for p in (json.loads(line) for line in (BANK / "passages.jsonl").open(encoding="utf-8"))
    }

    targets = []
    for q in qs:
        has_missing_img = any(not im.get("path") for im in q.get("images") or [])
        is_supp_need = q["source_type"] == "pdf_supplement" and (
            "选项待核对" in q["review_flags"] or bool(re.search(r"[如下]图|[如下]表", q["stem"]))
        )
        is_backfilled_opts = "选项由PDF补全" in q["review_flags"]
        if (has_missing_img or is_supp_need or is_backfilled_opts) and q.get("references"):
            ref = ps[q["references"][0]["ref_id"]]
            targets.append((q, ref))

    # Group by PDF file so each PDF is opened only once
    by_pdf = {}
    for q, ref in targets:
        by_pdf.setdefault(ref["file"], []).append((q, ref))

    crops_meta = {}
    total_saved = 0
    scale = 2.0

    for rel_pdf, items in sorted(by_pdf.items()):
        pdf_path = ROOT / rel_pdf
        doc = pdfium.PdfDocument(str(pdf_path))
        page_cache = {}

        def render_page(pno: int) -> Image.Image:
            if pno not in page_cache:
                page = doc[pno - 1]
                page_cache[pno] = page.render(scale=scale).to_pil().convert("RGB")
                page.close()
            return page_cache[pno]

        for q, ref in items:
            p_start = ref["page_start"]
            y_start = ref["y_start"]
            ans_pos = ref.get("answer_pos")
            if ans_pos:
                p_end, y_cut = ans_pos[0], ans_pos[1]
            else:
                p_end, y_cut = ref["page_end"], ref["y_end"]

            saved_entries = []
            for pno in range(p_start, p_end + 1):
                # Skip top-of-page answer cuts with no question content above them
                if pno == p_end and pno > p_start and y_cut <= 0.078:
                    continue

                im = render_page(pno)
                W, H = im.size
                x0 = int(W * 0.04)
                x1 = int(W * 0.96)

                if pno == p_start:
                    top_frac = max(0.032, y_start - 0.005)
                else:
                    top_frac = 0.032

                if pno == p_end:
                    # Cut strictly above the answer line/box
                    bot_frac = max(top_frac + 0.02, y_cut - 0.011)
                else:
                    bot_frac = 0.954

                y0 = int(H * top_frac)
                y1 = int(H * bot_frac)
                if y1 - y0 < 24:
                    continue

                crop = im.crop((x0, y0, x1, y1))
                crop = trim_vertical_whitespace(crop, pad=18)
                if crop.height < 28 or is_essentially_blank(crop):
                    continue

                fname = f"{q['id']}_p{pno:03d}.png"
                out_path = CROPS_DIR / fname
                crop.save(out_path, format="PNG", optimize=True)
                saved_entries.append(
                    {
                        "path": str(out_path.relative_to(ROOT)),
                        "source_pdf": rel_pdf,
                        "page": pno,
                        "width": crop.width,
                        "height": crop.height,
                        "kind": "pdf_crop",
                    }
                )
                total_saved += 1

            if saved_entries:
                crops_meta[q["id"]] = saved_entries

        page_cache.clear()
        doc.close()

    (DATA / "crops.json").write_text(
        json.dumps(crops_meta, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"Cropped {len(crops_meta)}/{len(targets)} questions -> {total_saved} PNGs saved in {CROPS_DIR}")
    missing = [q["id"] for q, _ in targets if q["id"] not in crops_meta]
    if missing:
        print("Questions with 0 crops:", missing)


if __name__ == "__main__":
    main()
