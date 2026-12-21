"""Rebuild the scraper's working cache from the site's committed JSON.

    python seed_cache.py          # writes data/roster_raw.csv + data/performances_raw.csv

`scraper/data/` is git-ignored, so a fresh checkout (e.g. the GitHub Action in
.github/workflows/update-data.yml) has no `roster_raw.csv` / `performances_raw.csv`.
Without them `history.py` would only know the active roster and `load.py` would
drop every alumnus. The committed `../data/athletes.json` + `performances.json`
already hold everything the cache would, so rebuild it from those:

- roster_raw.csv      one row per athlete in athletes.json (`active` as published;
                      roster.py recomputes it from the live team pages anyway)
- performances_raw.csv  every row of performances.json, minus the derived flags
                      (load.py recomputes those), plus every cross country
                      result in xc_results.json (season "x")

Rows come out under canonical ids with transfer windows already applied, which
is exactly what load.py would produce from them again, so a seed + load with no
scraping in between round-trips to the same JSON.

Refuses to overwrite an existing cache unless --force: on your own machine the
real cache is the better source.
"""

from __future__ import annotations

import argparse
import csv
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).resolve().parent
DATA_DIR = HERE / "data"
SITE_DIR = HERE.parent / "data"

_YEAR_LABEL = {1: "FR", 2: "SO", 3: "JR", 4: "SR", 5: "GR"}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--force", action="store_true", help="overwrite an existing cache")
    args = ap.parse_args(argv)

    roster_csv = DATA_DIR / "roster_raw.csv"
    perf_csv = DATA_DIR / "performances_raw.csv"
    if not args.force and (roster_csv.exists() or perf_csv.exists()):
        print(f"cache already exists in {DATA_DIR}; pass --force to overwrite", file=sys.stderr)
        return 1

    athletes = json.loads((SITE_DIR / "athletes.json").read_text("utf-8"))
    performances = json.loads((SITE_DIR / "performances.json").read_text("utf-8"))
    xc_path = SITE_DIR / "xc_results.json"
    xc_results = json.loads(xc_path.read_text("utf-8")) if xc_path.exists() else []
    DATA_DIR.mkdir(parents=True, exist_ok=True)

    with roster_csv.open("w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["athlete_id", "first_name", "last_name", "class_year", "sex", "active",
                    "sport"])
        for a in athletes:
            year = int(a.get("year") or 0)
            label = f"{_YEAR_LABEL.get(year, 'FR')}-{year}" if year else ""
            w.writerow([
                a["athlete_id"],
                a.get("first_name") or "",
                a.get("last_name") or "",
                label,
                a.get("sex") or "",
                1 if a.get("active") else 0,
                "xc" if a.get("xc_only") else "",
            ])

    cols = ["athlete_id", "event_id", "mark", "season", "date", "result_link", "place", "round",
            "distance"]
    with perf_csv.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=cols)
        w.writeheader()
        for p in performances:
            if p.get("source"):  # list_marks.csv rows: load.py re-adds them
                continue
            w.writerow({
                "athlete_id": p["athlete_id"],
                "event_id": p["event_id"],
                "mark": repr(float(p["mark"])),
                "season": p["season"],
                "date": p["date"],
                "result_link": p.get("result_link") or "",
                "place": p.get("place") or "",
                "round": p.get("round") or "",
            })

        for x in xc_results:
            w.writerow({
                "athlete_id": x["athlete_id"],
                "event_id": "",
                "mark": repr(float(x["mark"])),
                "season": "x",
                "date": x["date"],
                "result_link": f"https://www.tfrrs.org/results/xc/{x['meet_id']}/"
                if x.get("meet_id") else "",
                "place": x.get("place") or "",
                "round": "",
                "distance": x["distance"],
            })

    print(f"seeded {len(athletes)} athletes -> {roster_csv}")
    print(f"seeded {len(performances)} performances + {len(xc_results)} XC results -> {perf_csv}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
