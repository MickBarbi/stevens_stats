#!/usr/bin/env python3
"""OCR Stute pages locally (Tesseract) to find and check clippings as text.

Reading scans as images is slow; this downloads an issue's pages over IIIF
(iiif.py), OCRs them once with Tesseract and caches the text, then finds
each clipping's page by matching its transcription against the page text.

    python ocr.py issue 1980-05-02          # OCR (cached) every page of that issue
    python ocr.py locate [--flagged] [-j 4] # find the page of every clipping
                                            #  -> data/ocr_locate.json
    python ocr.py near <clipping-id> [N]    # OCR text around each [gap] in the
                                            #  clipping (N words of context)
    python ocr.py page <page_id>            # the cached OCR text of one page

Needs Tesseract (C:/Program Files/Tesseract-OCR, or TESSERACT env var).
Cache: scraper/archives/data/ocr/<page_id>.txt (git-ignored, like scraper/data).
"""

from __future__ import annotations

import io
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor

import iiif

HERE = pathlib.Path(__file__).resolve().parent
CACHE = HERE / "data" / "ocr"
ARCHIVES = HERE.parent.parent / "data" / "archives.json"
LOCATE = HERE / "data" / "ocr_locate.json"
TESS = os.environ.get("TESSERACT", r"C:\Program Files\Tesseract-OCR\tesseract.exe")
WIDTH = 2600  # px; enough for body type on these pages, ~2-4 s per page


def page_text(page_id: int) -> str:
    out = CACHE / f"{page_id}.txt"
    if out.exists():
        return out.read_text("utf-8")
    CACHE.mkdir(parents=True, exist_ok=True)
    img = iiif.image(page_id, width=WIDTH)
    with tempfile.TemporaryDirectory() as d:
        src = pathlib.Path(d) / "p.jpg"
        src.write_bytes(img)
        # psm 1: automatic layout with column detection
        r = subprocess.run([TESS, str(src), "stdout", "--psm", "1"],
                           capture_output=True, timeout=300)
    text = r.stdout.decode("utf-8", "replace")
    out.write_text(text, "utf-8")
    return text


def issue_pages(date: str) -> list[tuple[int, int, int]]:
    """[(issue id, page id, page no)]"""
    return [(i, p, n) for n, (i, p) in enumerate(iiif.pages(date), 1)]


WORD = re.compile(r"[a-z0-9]+")


def words(s: str) -> list[str]:
    return WORD.findall(s.lower())


def grams(ws: list[str], k: int = 3) -> set[str]:
    return {" ".join(ws[i:i + k]) for i in range(len(ws) - k + 1)}


def locate_one(c: dict) -> dict:
    """Best-matching page for a clipping: share of its word 3-grams found."""
    try:
        pages = issue_pages(c["date"])
    except (SystemExit, ValueError):  # no issue that day, or a month-only date
        return {"id": c["id"], "error": "no issue on that date"}
    target = grams([w for w in words(c["transcription"]) if len(w) > 1])
    best = None
    # sports sit at the back: check pages last-first, stop at a clear match
    for iid, pid, n in reversed(pages):
        g = grams([w for w in words(page_text(pid)) if len(w) > 1])
        score = len(target & g) / max(1, len(target))
        if not best or score > best["score"]:
            best = {"id": c["id"], "issue": iid, "page": pid, "page_no": n, "score": round(score, 3)}
        if score >= 0.5:
            break
    return best or {"id": c["id"], "error": "no pages"}


def flagged(c: dict) -> bool:
    gap = re.search(r"\[[^\]]{0,80}\]", c["transcription"])
    note = re.search(r"illegible|garbled|unclear|could not|uncertain|OCR|cut off|crop|ends mid|"
                     r"not present|may continue|faded|verify|interleave|out of order|scrambled",
                     c.get("confidence_notes") or "", re.I)
    return bool(gap or note) and not c.get("scan")


def cmd_locate(args: list[str]) -> None:
    clips = json.loads(ARCHIVES.read_text("utf-8"))
    if "--flagged" in args:
        clips = [c for c in clips if flagged(c)]
    jobs = int(args[args.index("-j") + 1]) if "-j" in args else 4
    done = json.loads(LOCATE.read_text("utf-8")) if LOCATE.exists() else {}
    todo = [c for c in clips if c["id"] not in done]
    print(f"{len(todo)} clippings to locate ({len(done)} already)", flush=True)
    with ThreadPoolExecutor(jobs) as ex:
        for k, r in enumerate(ex.map(locate_one, todo), 1):
            done[r["id"]] = r
            if k % 5 == 0 or k == len(todo):
                LOCATE.parent.mkdir(parents=True, exist_ok=True)
                LOCATE.write_text(json.dumps(done, indent=1), "utf-8")
                print(f"  {k}/{len(todo)}", flush=True)


def near(cid: str, n: int = 25) -> None:
    """For each [gap] in a clipping, print the OCR text between the words around it."""
    c = next(x for x in json.loads(ARCHIVES.read_text("utf-8")) if x["id"] == cid)
    loc = json.loads(LOCATE.read_text("utf-8")).get(cid) if LOCATE.exists() else None
    loc = loc or locate_one(c)
    print(f"{cid}: page {loc.get('page_no')} ({loc.get('page')}), match {loc.get('score')}")
    ocr = page_text(loc["page"])
    flat = re.sub(r"-\n(\w)", r"\1", ocr)  # rejoin hyphenated line breaks
    flat_ws = words(flat)
    t = c["transcription"]
    for m in re.finditer(r"\[[^\]]{0,120}\]", t):
        before = [w for w in words(t[:m.start()])][-4:]
        after = [w for w in words(t[m.end():])][:4]
        i = _find(flat_ws, before)
        j = _find(flat_ws, after, start=(i or 0))
        print(f"\n  gap {m.group(0)!r}")
        if i is None:
            print("    (context before the gap not found in the OCR)")
            continue
        seg = flat_ws[max(0, i - n): (j + len(after) if j is not None else i + n * 2)]
        print("    OCR:", " ".join(seg))


def report(cid: str, n: int = 40) -> None:
    """Flag, gap context, and what the page prints just before/after the clipping."""
    c = next(x for x in json.loads(ARCHIVES.read_text("utf-8")) if x["id"] == cid)
    loc = json.loads(LOCATE.read_text("utf-8")).get(cid) if LOCATE.exists() else None
    loc = loc or locate_one(c)
    ws = words(re.sub(r"-\n(\w)", r"\1", page_text(loc["page"])))
    t = c["transcription"]
    print(f"=== {cid}  p{loc.get('page_no')} ({loc.get('page')}) match {loc.get('score')}")
    print("NOTE:", (c.get("confidence_notes") or "")[:300])
    tw = words(re.sub(r"\[[^\]]*\]", " ", t))
    i = _find(ws, tw[:5])
    j = None
    for k in range(len(tw) - 6, max(len(tw) - 60, 0), -3):  # last findable run of words
        j = _find(ws, tw[k:k + 5], start=(i or 0))
        if j is not None:
            break
    if i is not None:
        print("BEFORE:", " ".join(ws[max(0, i - 5 - 25):i - 5]))
    if j is not None:
        print("AFTER: ", " ".join(ws[j:j + n]))
    for m in re.finditer(r"\[[^\]]{0,120}\]", t):
        b = words(t[:m.start()])[-4:]
        a = words(t[m.end():])[:4]
        x = _find(ws, b)
        y = _find(ws, a, start=x or 0) if x is not None else None
        seg = ws[x:(y - len(a)) if y and y - x < 120 else x + 25] if x is not None else None
        print(f"GAP {m.group(0)[:50]!r} ->", " ".join(seg) if seg is not None else "(context not found)")


def _find(ws: list[str], probe: list[str], start: int = 0) -> int | None:
    """Index just past `probe` in ws (fuzzy: 3 of 4 words in order)."""
    if not probe:
        return None
    for i in range(start, len(ws) - len(probe) + 1):
        hits = sum(ws[i + k] == p for k, p in enumerate(probe))
        if hits >= max(1, len(probe) - 1):
            return i + len(probe)
    return None


def page_tsv(page_id: int) -> list[dict]:
    """Word boxes (in WIDTH-px coordinates) from Tesseract's TSV output, cached."""
    out = CACHE / f"{page_id}.tsv"
    if not out.exists():
        img = iiif.image(page_id, width=WIDTH)
        with tempfile.TemporaryDirectory() as d:
            src = pathlib.Path(d) / "p.jpg"
            src.write_bytes(img)
            r = subprocess.run([TESS, str(src), "stdout", "--psm", "1", "tsv"],
                               capture_output=True, timeout=300)
        out.write_text(r.stdout.decode("utf-8", "replace"), "utf-8")
    rows = []
    lines = out.read_text("utf-8").splitlines()
    head = lines[0].split("\t")
    for ln in lines[1:]:
        f = dict(zip(head, ln.split("\t")))
        if f.get("text", "").strip():
            rows.append({"w": f["text"].lower(), "x": int(f["left"]), "y": int(f["top"]),
                         "x2": int(f["left"]) + int(f["width"]), "y2": int(f["top"]) + int(f["height"])})
    return rows


def zoom(page_id: int, phrase: str, out: str, lines_around: int = 3) -> None:
    """Crop the scan around the first place `phrase` (a few words) appears."""
    rows = page_tsv(page_id)
    probe = words(phrase)
    toks = [WORD.findall(r["w"]) for r in rows]
    best = None
    for i in range(len(rows)):
        hits = sum(1 for k, p in enumerate(probe)
                   if i + k < len(rows) and p in toks[i + k])
        if not best or hits > best[0]:
            best = (hits, i)
    hits, i = best
    seg = rows[i:i + len(probe)]
    lh = max(r["y2"] - r["y"] for r in seg) * 1.6
    x = min(r["x"] for r in seg) - 300
    x2 = max(r["x2"] for r in seg) + 300
    y = min(r["y"] for r in seg) - lh * lines_around
    y2 = max(r["y2"] for r in seg) + lh * lines_around
    info = json.loads(iiif._get(f"{iiif.IMG}:{page_id}/info.json"))
    s = info["width"] / WIDTH
    x, y = max(0, x), max(0, y)
    region = f"{int(x * s)},{int(y * s)},{int((x2 - x) * s)},{int((y2 - y) * s)}"
    pathlib.Path(out).write_bytes(iiif.image(page_id, region, 900))
    print(f"matched {hits}/{len(probe)} words; region {region}")


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 1
    cmd, *a = argv
    if cmd == "issue":
        for iid, pid, n in issue_pages(a[0]):
            print(f"p{n} page {pid}: {len(page_text(pid))} chars")
    elif cmd == "locate":
        cmd_locate(a)
    elif cmd == "near":
        near(a[0], int(a[1]) if len(a) > 1 else 25)
    elif cmd == "report":
        for cid in a:
            report(cid)
    elif cmd == "zoom":
        zoom(int(a[0]), a[1], a[2])
    elif cmd == "page":
        print(page_text(int(a[0])))
    else:
        print(__doc__)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
