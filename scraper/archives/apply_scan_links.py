#!/usr/bin/env python3
"""Add "scan" links to batch clippings from ocr.py's page matches.

    python apply_scan_links.py [--min 0.35] [--dry-run]

Reads data/ocr_locate.json (ocr.py locate). A clipping whose transcription
matches its page's OCR text at or above --min (share of word 3-grams) gets
"scan": {issue, page, page_no} in its batch entry; lower scores are listed
for a human look. Clippings that already have a scan are left alone.
"""

from __future__ import annotations

import json
import pathlib
import sys

import patch_batch

HERE = pathlib.Path(__file__).resolve().parent
LOCATE = HERE / "data" / "ocr_locate.json"
ARCHIVES = HERE.parent.parent / "data" / "archives.json"


def main(argv: list[str]) -> int:
    lo = float(argv[argv.index("--min") + 1]) if "--min" in argv else 0.35
    dry = "--dry-run" in argv
    found = json.loads(LOCATE.read_text("utf-8"))
    clips = {c["id"]: c for c in json.loads(ARCHIVES.read_text("utf-8"))}
    ok = weak = 0
    for cid, r in sorted(found.items()):
        c = clips.get(cid)
        if not c or c.get("scan") or "page" not in r:
            continue
        if r["score"] < lo:
            weak += 1
            print(f"  weak {r['score']:.2f}  {cid}  (page {r['page_no']})")
            continue
        fix = {"deck": c["deck"], "slide": c["slide"],
               # the batch entry's own opening (archives.json keeps it verbatim)
               "transcription_starts": c["transcription"][:40],
               "set": {"scan": {"issue": r["issue"], "page": r["page"], "page_no": r["page_no"]}}}
        if dry:
            ok += 1
            continue
        try:
            patch_batch.apply(fix)
            ok += 1
        except SystemExit as e:  # merged/split clippings whose opening moved
            print(f"  skip {cid}: {e}")
    print(f"{ok} scan links {'would be ' if dry else ''}added; {weak} below {lo}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
