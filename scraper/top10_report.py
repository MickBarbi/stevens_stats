"""Report results that would make an all-time top-10 list but aren't on it.

    python scraper/top10_report.py                   # print every pending mark
    python scraper/top10_report.py --base-ref HEAD~1 # mark which ones are new
    python scraper/top10_report.py --base-ref HEAD~1 --issue   # + open an issue

The lists (data/top10.json) are kept by hand, so a new top-10 mark shows up in
the results before anyone adds it. The site works these out at build time
(pendingTop10() in lib/data/topTen.ts) and writes them to /top10-pending.json; this
reads that file, so run it after `npm run build`.

Relays come the same way, from /top10-pending-relays.json: a season's fastest
Stevens team that beats what the list has for that season (relays count one
team per season) and would place. A pending relay is new when it isn't in
data/relays.json at --base-ref.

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
# The lists the site's build writes: out/ since the site builds as static
# files (docs/STATIC_PLAN.md), .next/server/app/ from an older server build.
BUILT_PATHS = [
    ROOT / "out/top10-pending.json",
    ROOT / ".next/server/app/top10-pending.json.body",
]
BUILT = next((p for p in BUILT_PATHS if p.exists()), BUILT_PATHS[0])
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


def relay_key(r: dict) -> tuple:
    return (r["event_name"], r["gender"], r["season"][0], r["date"], round(r["mark"], 2))


def relay_keys_at(ref: str) -> set[tuple] | None:
    try:
        raw = subprocess.run(
            ["git", "show", f"{ref}:data/relays.json"],
            cwd=ROOT, capture_output=True, text=True, check=True,
        ).stdout
    except subprocess.CalledProcessError:
        return None  # no relays.json yet: every pending relay is new
    return {
        (r["event"], r["gender"], m["season"], m["date"], round(r["mark"], 2))
        for m in json.loads(raw).values() for r in m["relays"]
    }


def relay_table(rows: list[dict]) -> str:
    out = ["| Relay | Time | Would place | List has for that season | Date | Team |",
           "|---|---|---|---|---|---|"]
    for r in rows:
        who = "Men's" if r["gender"] == "m" else "Women's"
        now = f"#{r['list_rank']} ({r['list_mark']})" if r.get("list_rank") else "nothing"
        meet = (f"[{r['meet']}]({SITE}/meet/{r['meet_slug']}#relays)"
                if r.get("meet_slug") else r["meet"])
        out.append(
            f"| {who} {r['season']} {r['event_name']} | [{r['mark_display']}]({r['result_link']}) "
            f"| #{r['rank']} | {now} | {r['date']}, {meet} | {', '.join(r['legs']) or '?'} |"
        )
    return "\n".join(out)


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

RELAY_CHECK = (
    "Relays count one team per season (indoor and outdoor apart): a new time "
    "replaces that season's entry on the list, whoever ran it. If one doesn't "
    "count, add it to `data/top10_exclusions.json` as a relay "
    "(`relay`, `gender`, `season`, `mark`, `reason`)."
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
    # the relays' list sits beside it: top10-pending-relays.json(.body)
    relays_file = args.file.with_name(args.file.name.replace("top10-pending", "top10-pending-relays", 1))
    relays = json.loads(relays_file.read_text()) if relays_file.exists() else []

    new: list[dict] = []
    new_relays: list[dict] = []
    if args.base_ref:
        old = keys_at(args.base_ref)
        if old is None:
            print(f"Can't read data/performances.json at {args.base_ref}; "
                  "treating nothing as new.", file=sys.stderr)
        else:
            new = [r for r in pending if result_key(r) not in old]
            old_relays = relay_keys_at(args.base_ref) or set()
            new_relays = [r for r in relays if relay_key(r) not in old_relays]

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
    lines += ["", "## All-time relay lists", ""]
    if not relays:
        lines.append("No relay times are waiting to be added to a top-10 list.")
    else:
        if args.base_ref:
            lines += [f"**{len(new_relays)} new** this refresh, "
                      f"{len(relays)} waiting in all.", ""]
            if new_relays:
                lines += ["### New", "", relay_table(new_relays), ""]
            lines += ["### All waiting", ""]
        lines += [relay_table(relays), "", RELAY_CHECK]
    report = "\n".join(lines) + "\n"
    print(report)

    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a") as f:
            f.write(report)

    if args.issue and (new or new_relays):
        n = len(new) + len(new_relays)
        events = sorted({f"{r['name']} ({r['event_name']})" for r in new}) + sorted(
            {f"{'Men' if r['gender'] == 'm' else 'Women'}'s {r['event_name']}" for r in new_relays}
        )
        title = "New all-time top-10 mark" + ("s" if n > 1 else "") + \
            ": " + ", ".join(events)
        if len(title) > 200:
            title = f"{n} new all-time top-10 marks"
        body = "\n".join([
            "The latest data refresh has results that would make an all-time "
            "top-10 list. The home feed already shows them with a "
            "\"#N all-time\" badge.",
            "",
            *([table(new), "", CHECK, ""] if new else []),
            *([relay_table(new_relays), "", RELAY_CHECK] if new_relays else []),
            "",
            "_Opened by the \"Update data\" Action (scraper/top10_report.py)._",
        ])
        subprocess.run(["gh", "issue", "create", "--title", title,
                        "--body", body], cwd=ROOT, check=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
