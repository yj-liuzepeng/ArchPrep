#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

echo "=== 1/3. Running Vision OCR on any newly added PDFs under output/pdf/ ==="
if [ ! -x tmp/pdfs/ocr ]; then
  mkdir -p tmp/pdfs
  swiftc -O tools/Recognize.swift -o tmp/pdfs/ocr
fi
./tmp/pdfs/ocr

echo "=== 2/3. Rebuilding structured question bank (SQLite + JSONL) ==="
if [ -f data/open_sources/awesome-ruankao/ATTRIBUTION.md ]; then
  python3 tools/import_open_sources.py
fi
python3 tools/build_bank.py

echo "=== 3/3. Updating PDF crops for any questions with missing images ==="
PY_PDF="${PY_PDF:-}"
if [ -n "$PY_PDF" ] && [ -x "$PY_PDF" ]; then
  "$PY_PDF" tools/crop_missing_images.py
  python3 tools/build_bank.py
elif [ -x ".venv/bin/python" ] && .venv/bin/python -c "import pypdfium2, PIL" 2>/dev/null; then
  .venv/bin/python tools/crop_missing_images.py
  python3 tools/build_bank.py
elif python3 -c "import pypdfium2, PIL" 2>/dev/null; then
  python3 tools/crop_missing_images.py
  python3 tools/build_bank.py
else
  echo "Note: pypdfium2/Pillow not in default python3; skipped PDF cropping."
fi

echo "Done! Updated bank at data/bank/archprep.sqlite"
