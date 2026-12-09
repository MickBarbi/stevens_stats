"""Record whether each indoor meet was on a banked or flat track.

    python track_types.py                  # fetch only meets not in the file yet
    python track_types.py --retry-unknown  # also re-fetch meets stored as unknown
    python track_types.py --limit 5        # first 5 to fetch (smoke test)

Indoor conference standards differ by track: a banked mark has to beat the
banked standard, a flat mark the flat one (data/qualifying_standards.json,
`*_banked_standard`). TFRRS prints the track in each meet page's header,
e.g. "200m (Banked)" / "200m (Flat)" — see `tfrrs.parse_meet_track`.

Reads   ../data/performances.json   (the indoor meet ids, from each result_link)
Writes  ../data/meet_tracks.json    {meet_id: {"track", "size", "meet"}}

`meet_tracks.json` is committed and is a cache: a meet is fetched once, the
first time it shows up, so a normal run fetches only that weekend's meets.
  track  "banked" | "flat" | null (TFRRS didn't say; treated as flat)
  size   track length in metres (200, 300, ...) or null
  meet   the meet name from the link, so the file is readable by hand
Hand edits stick: fix a wrong or unknown entry and it is never re-fetched
(unless it is still null and you pass --retry-unknown). A meet whose page
fails to load is left out, so the next run tries it again.
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

import tfrrs

SITE_DIR = pathlib.Path(__file__).resolve().parent.parent / "data"
PERFORMANCES = SITE_DIR / "performances.json"
OUT = SITE_DIR / "meet_tracks.json"

_MEET_LINK = re.compile(r"/results/(\d+)/\d+/([^/]+)/")


def indoor_meets(perf_path: pathlib.Path) -> dict[str, str]:
    """meet_id -> readable meet name, for every meet with an indoor mark."""
    out: dict[str, str] = {}
    for p in json.loads(perf_path.read_text("utf-8")):
        if p.get("season") != "i":
            continue
        m = _MEET_LINK.search(p.get("result_link") or "")
        if m and m.group(1) not in out:
            out[m.group(1)] = re.sub(r"_+", " ", m.group(2)).strip()
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--retry-unknown", action="store_true",
                    help="also re-fetch meets stored with track null")
    ap.add_argument("--limit", type=int, help="fetch at most N meets")
    args = ap.parse_args(argv)

    meets = indoor_meets(PERFORMANCES)
    known: dict[str, dict] = {}
    if OUT.exists():
        known = json.loads(OUT.read_text("utf-8"))

    todo = [
        mid for mid in sorted(meets, key=int)
        if mid not in known or (args.retry_unknown and known[mid].get("track") is None)
    ]
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(meets)} indoor meets, {len(known)} already known, {len(todo)} to fetch")

    failed = 0
    for n, mid in enumerate(todo, 1):
        url = f"{tfrrs.TFRRS_BASE}/results/{mid}"
        print(f"({n}/{len(todo)}) {url}  {meets[mid]}")
        soup = tfrrs.fetch(url)
        if soup is None:
            failed += 1
            continue  # left out -> retried next run
        track, size = tfrrs.parse_meet_track(soup)
        known[mid] = {"track": track, "size": size, "meet": meets[mid]}
        print(f"    {track or 'UNKNOWN'}{f' ({size}m)' if size else ''}")

    OUT.write_text(
        json.dumps({k: known[k] for k in sorted(known, key=int)}, indent=1, ensure_ascii=False)
        + "\n",
        encoding="utf-8",
    )
    counts: dict[str, int] = {}
    for v in known.values():
        counts[v.get("track") or "unknown"] = counts.get(v.get("track") or "unknown", 0) + 1
    print(f"\nwrote {len(known)} meets -> {OUT}  {counts}"
          + (f"; {failed} failed (will retry)" if failed else ""))
    oversized = sorted({v["size"] for v in known.values() if v.get("size") and v["size"] != 200})
    if oversized:
        print(f"note: non-200m tracks present: {oversized} m")
    return 1 if failed and failed == len(todo) else 0


if __name__ == "__main__":
    raise SystemExit(main())
