"""Report results that would make an all-time top-10 list but aren't on it.

    python scraper/top10_report.py                   # print every pending mark
    python scraper/top10_report.py --base-ref HEAD~1 # mark which ones are new
    python scraper/top10_report.py --base-ref HEAD~1 --issue   # + open an issue

The lists (data/top10.json) are kept by hand, so a new top-10 mark shows up in
the results before anyone adds it. The site works these out at build time
(pendingTop10() in lib/data.ts) and writes them to /top10-pending.json; this
reads that file, so run it after `npm run build`.

A pending mark is "new" when its result (athlete, event, season, date, mark)
isn't in data/performances.json at --base-ref. The "Update data" Action runs
this after it commits a refresh, with --base-ref set to the commit before, and
--issue opens one GitHub issue listing the new ones (needs the gh CLI and
GH_TOKEN). Every pending mark, new or not, goes on the run's summary page.

Before adding one to data/top10.json, check it on TFRRS: a wind-aided mark
(over +2.0 m/s) or one from competing unattached doesn't count. Put those in
data/top10_exclusions.json so they stop being reported (see data/README.md).
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
BUILT = ROOT / ".next/server/app/top10-pending.json.body"
SITE = "https://stevens-stats.com"


def result_key(r: dict) -> tuple:
    season = r["season"][0]  # "indoor"/"outdoor" in the report, "i"/"o" in the data
    return (r["athlete_id"], r["event_id"], season, r["date"], round(r["mark"], 2))


def keys_at(ref: str) -> set[tuple] | None:
    try:
        raw = subprocess.run(
            ["git", "show", f"{ref}:data/performances.json"],
            cwd=ROOT, capture_output=True, text=True, check=True,
        ).stdout
    except subprocess.CalledProcessError:
        return None
    return {result_key(p) for p in json.loads(raw)}


def table(rows: list[dict]) -> str:
    out = ["| Athlete | Event | Mark | Would place | Now on list | Date |",
           "|---|---|---|---|---|---|"]
    for r in rows:
        who = "Men's" if r["gender"] == "m" else "Women's"
        mark = (f"[{r['mark_display']}]({r['result_link']})"
                if r.get("result_link") else r["mark_display"])
        now = f"#{r['list_rank']}" if r.get("list_rank") else "no"
        out.append(
            f"| [{r['name']}]({SITE}/athlete/{r['athlete_id']}) "
            f"| {who} {r['season']} {r['event_name']} | {mark} | #{r['rank']} "
            f"| {now} | {r['date']} |"
        )
    return "\n".join(out)


CHECK = (
    "Check each one on TFRRS before adding it to `data/top10.json`: a "
    "wind-aided mark (over +2.0 m/s) or one from competing unattached doesn't "
    "count. Add those to `data/top10_exclusions.json` so they stop being "
    "reported."
)


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--base-ref", help="git ref to compare with; pending marks "
                    "whose result isn't there are new")
    ap.add_argument("--issue", action="store_true",
                    help="open a GitHub issue for the new ones (gh CLI)")
    ap.add_argument("--file", type=pathlib.Path, default=BUILT)
    args = ap.parse_args()

    if not args.file.exists():
        print(f"{args.file} not found: run `npm run build` first", file=sys.stderr)
        return 1
    pending = json.loads(args.file.read_text())

    new: list[dict] = []
    if args.base_ref:
        old = keys_at(args.base_ref)
        if old is None:
            print(f"Can't read data/performances.json at {args.base_ref}; "
                  "treating nothing as new.", file=sys.stderr)
        else:
            new = [r for r in pending if result_key(r) not in old]

    lines = ["## All-time top-10 lists", ""]
    if not pending:
        lines.append("No results are waiting to be added to a top-10 list.")
    else:
        if args.base_ref:
            lines += [f"**{len(new)} new** this refresh, "
                      f"{len(pending)} waiting in all.", ""]
            if new:
                lines += ["### New", "", table(new), ""]
            lines += ["### All waiting", ""]
        lines += [table(pending), "", CHECK]
    report = "\n".join(lines) + "\n"
    print(report)

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a") as f:
            f.write(report)

    if args.issue and new:
        events = sorted({f"{r['name']} ({r['event_name']})" for r in new})
        title = "New all-time top-10 mark" + ("s" if len(new) > 1 else "") + \
            ": " + ", ".join(events)
        if len(title) > 200:
            title = f"{len(new)} new all-time top-10 marks"
        body = "\n".join([
            "The latest data refresh has results that would make an all-time "
            "top-10 list. The home feed already shows them with a "
            "\"#N all-time\" badge.",
            "",
            table(new),
            "",
            CHECK,
            "",
            "_Opened by the \"Update data\" Action (scraper/top10_report.py)._",
        ])
        subprocess.run(["gh", "issue", "create", "--title", title,
                        "--body", body], cwd=ROOT, check=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
