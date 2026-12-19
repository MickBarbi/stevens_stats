#!/usr/bin/env python3
"""Read Stute scans through the archive's IIIF service.

Since late 2026 stevensarchives.contentdm.oclc.org sits behind a Cloudflare
browser check: the search page and the APIs search_cdm.py uses answer scripts
with 403. Its IIIF service (the standard image API libraries expose for other
tools) is left open, so this reads the scans through that instead. IIIF has no
search and no OCR text: find the issue by date and read the page.

    python iiif.py index                      # (re)build iiif_index.json: date -> issue
    python iiif.py issue 1980-05-02           # list the issue's pages
    python iiif.py sheet 1980-05-02 OUT.jpg   # every page side by side, numbered
    python iiif.py page 1980-05-02 8 OUT.jpg  # one page, ~1000px wide
    python iiif.py crop 12958 0.58 0.70 0.42 0.30 OUT.jpg
                                              # page id, x y w h as fractions, full res
    python iiif.py link 12958                 # the page's address on the archive site

A clipping's scan is credited in its batch entry as
"scan": {"issue": <id>, "page": <id>, "page_no": <n>}.
"""

from __future__ import annotations

import io
import json
import pathlib
import re
import sys
import time
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
INDEX = HERE / "iiif_index.json"
SITE = "https://stevensarchives.contentdm.oclc.org"
IMG = "https://cdm16277.contentdm.oclc.org/iiif/2/StevensNP01"  # the image service the manifests name
UA = "Mozilla/5.0 (compatible; stevens-stats-archive-search/1.0)"
COLL = "StevensNP01"


def _get(url: str) -> bytes:
    url = url.replace("http://", "https://")
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("unreachable")


def build_index() -> dict[str, list[int]]:
    """date -> [issue ids] (a date can have more than one item)."""
    out: dict[str, list[int]] = {}
    i = 1
    while True:
        page = json.loads(_get(f"{SITE}/iiif/{COLL}/p{i}.json"))
        ms = page.get("manifests", [])
        if not ms:
            break
        for m in ms:
            d = re.search(r"\d{4}-\d{2}-\d{2}", m.get("label") or "")
            iid = int(re.search(r":(\d+)/manifest", m["@id"]).group(1))
            if d:
                out.setdefault(d.group(0), []).append(iid)
        i += 1
        time.sleep(0.3)
    # The listing says 2546 issues but only serves the 1546 with ids >= ~7000
    # (1946 on, plus a few). The rest are still there: an issue is a block of
    # consecutive ids, its pages then the issue itself, so walk down from the
    # lowest listed id, one issue at a time.
    lowest = min(i for ids in out.values() for i in ids)
    seen = {i for ids in out.values() for i in ids}
    k, found = lowest - 1, 0
    while k > 0:
        try:
            m = json.loads(_get(f"{SITE}/iiif/info/{COLL}/{k}/manifest.json"))
        except Exception:
            k -= 1
            continue
        canv = m.get("sequences", [{}])[0].get("canvases", [])
        d = re.search(r"\d{4}-\d{2}-\d{2}", m.get("label") or "")
        if len(canv) > 1 and d:  # an issue (a lone page has one canvas)
            if k not in seen:
                out.setdefault(d.group(0), []).append(k)
                found += 1
            first = min(int(c["images"][0]["resource"]["service"]["@id"].rsplit(":", 1)[1]) for c in canv)
            k = min(first, k) - 1
        else:
            k -= 1
        if found and found % 100 == 0:
            print(f"  ... {found} more issues (at id {k})", flush=True)
        time.sleep(0.15)
    print(f"walked below id {lowest}: {found} issues the listing leaves out")
    INDEX.write_text(json.dumps(dict(sorted(out.items())), indent=0) + "\n", encoding="utf-8")
    print(f"{sum(map(len, out.values()))} issues -> {INDEX.name}")
    return out


def index() -> dict[str, list[int]]:
    return json.loads(INDEX.read_text("utf-8")) if INDEX.exists() else build_index()


def pages(date: str) -> list[tuple[int, int]]:
    """[(issue id, page id)] for every page of every issue on that date."""
    ids = index().get(date)
    if not ids:
        raise SystemExit(f"no issue dated {date}; nearest: {nearest(date)}")
    out = []
    for iid in ids:
        m = json.loads(_get(f"{SITE}/iiif/info/{COLL}/{iid}/manifest.json"))
        for c in m["sequences"][0]["canvases"]:
            svc = c["images"][0]["resource"]["service"]["@id"]
            out.append((iid, int(svc.rsplit(":", 1)[1])))
    return out


def nearest(date: str, n: int = 6) -> list[str]:
    ds = sorted(index())
    return sorted(ds, key=lambda d: abs(_days(d) - _days(date)))[:n]


def _days(d: str) -> int:
    y, m, dd = (int(x) for x in d.split("-"))
    return y * 372 + m * 31 + dd


def image(page_id: int, region: str = "full", width: int = 1000) -> bytes:
    return _get(f"{IMG}:{page_id}/{region}/{width},/0/default.jpg")


def sheet(date: str, out: str, thumb: int = 520) -> None:
    from PIL import Image, ImageDraw

    ps = pages(date)
    ims = [Image.open(io.BytesIO(image(p, width=thumb))).convert("RGB") for _, p in ps]
    cols = min(4, len(ims))
    rows = -(-len(ims) // cols)
    h = max(i.height for i in ims)
    canvas = Image.new("RGB", (cols * thumb, rows * (h + 30)), "white")
    d = ImageDraw.Draw(canvas)
    for k, im in enumerate(ims):
        x, y = (k % cols) * thumb, (k // cols) * (h + 30)
        canvas.paste(im, (x, y + 30))
        d.rectangle([x, y, x + 120, y + 28], fill="black")
        d.text((x + 6, y + 6), f"p{k + 1}  {ps[k][1]}", fill="white")
    canvas.save(out, quality=85)
    print("\n".join(f"p{k + 1}: page {p} (issue {i})" for k, (i, p) in enumerate(ps)))


def crop(page_id: int, x: float, y: float, w: float, h: float, out: str, width: int = 1700) -> None:
    info = json.loads(_get(f"{IMG}:{page_id}/info.json"))
    W, H = info["width"], info["height"]
    region = f"{int(x * W)},{int(y * H)},{int(w * W)},{int(h * H)}"
    pathlib.Path(out).write_bytes(image(page_id, region, min(width, int(w * W))))


def link(page_id: int) -> str:
    return f"{SITE}/digital/collection/{COLL}/id/{page_id}"


def main(argv: list[str]) -> int:
    if not argv:
        print(__doc__)
        return 1
    cmd, *a = argv
    if cmd == "index":
        build_index()
    elif cmd == "issue":
        for k, (i, p) in enumerate(pages(a[0]), 1):
            print(f"p{k}: page {p} (issue {i})")
    elif cmd == "sheet":
        sheet(a[0], a[1])
    elif cmd == "page":
        ps = pages(a[0])
        _, p = ps[int(a[1]) - 1]
        pathlib.Path(a[2]).write_bytes(image(p))
        print(f"page {p}")
    elif cmd == "crop":
        crop(int(a[0]), *map(float, a[1:5]), a[5], *(int(v) for v in a[6:7]))
    elif cmd == "link":
        print(link(int(a[0])))
    elif cmd == "near":
        print(nearest(a[0]))
    else:
        print(__doc__)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
