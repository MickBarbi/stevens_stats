"""Safety net for a data refresh: compare the freshly built data/*.json with
the committed version and refuse (exit 1) if something looks broken.

    python scraper/check_refresh.py                 # compare with HEAD
    python scraper/check_refresh.py --allow-drops   # report drops, don't fail on them
    python scraper/check_refresh.py --base-ref origin/master

Run by the "Update data" GitHub Action after load.py and before anything is
committed, so a bad scrape never reaches the live site. If TFRRS changes its
HTML, a profile page can still load but parse as "no results"; history.py
then replaces that athlete's cached rows with nothing. This catches that.

Fails when:
- an athlete disappears from athletes.json (they are never dropped on purpose:
  former athletes stay with "active": false; merges go through
  athlete_aliases.csv, which is not part of a refresh)
- an athlete with 3+ results loses more than half of them
- more than 25 results disappear in total
- the result count shrinks overall by more than 1%
- a result has a bad value: unknown athlete or event, mark <= 0, a date that
  isn't YYYY-MM-DD or is in the future, season not i/o
- a top-10 entry links to an athlete id that doesn't exist
- more than 25 results lose the place they had (TFRRS's "Meet Results" tab
  stopped parsing)
- the same drop rules for cross country (xc_results.json, checked on its
  own: a runner with 3+ XC results losing over half, more than 25 gone, or
  the count shrinking over 1%), and an XC result with a bad value
  (check_data.xc_problems)

A result "disappears" when no new row has the same athlete, event, season,
date and mark. TFRRS does occasionally fix or remove a result, which shows up
here as a small drop and passes. After a deliberate big change (a merge, a
re-split), run the Action with "allow drops" ticked, or commit by hand.

Prints a summary of what changed (also to the Action's run summary page).
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import subprocess
import sys
from collections import Counter, defaultdict

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from check_data import performance_problems, xc_problems  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

MAX_TOTAL_DROPS = 25
MAX_SHRINK = 0.01


def _old(ref: str, name: str):
    try:
        out = subprocess.run(
            ["git", "show", f"{ref}:data/{name}"],
            cwd=ROOT, check=True, capture_output=True, text=True,
        ).stdout
    except subprocess.CalledProcessError:
        return None
    return json.loads(out)


def _key(p: dict) -> tuple:
    return (p["athlete_id"], p["event_id"], p["season"], p["date"], round(float(p["mark"]), 2))


def _xc_key(r: dict) -> tuple:
    return (r["athlete_id"], r["meet_id"], r["distance"], r["date"], round(float(r["mark"]), 2))


def drop_problems(old_keys: set, new_keys: set, what: str) -> list[str]:
    """The drop rules, for one set of result keys (athlete id first)."""
    out = []
    lost = old_keys - new_keys
    old_count = Counter(k[0] for k in old_keys)
    for aid, n in sorted(Counter(k[0] for k in lost).items(), key=lambda x: -x[1]):
        if old_count[aid] >= 3 and n > old_count[aid] / 2:
            out.append(f"athlete {aid} lost {n} of {old_count[aid]} {what}")
    if len(lost) > MAX_TOTAL_DROPS:
        out.append(f"{len(lost)} {what} disappeared (limit {MAX_TOTAL_DROPS})")
    if old_keys and len(new_keys) < len(old_keys) * (1 - MAX_SHRINK):
        out.append(f"{what} count shrank {len(old_keys)} -> {len(new_keys)} "
                   f"(more than {MAX_SHRINK:.0%})")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base-ref", default="HEAD", help="git ref to compare with (default: HEAD)")
    ap.add_argument("--allow-drops", action="store_true",
                    help="report lost athletes/results but don't fail on them")
    args = ap.parse_args(argv)

    athletes = json.loads((DATA / "athletes.json").read_text("utf-8"))
    perfs = json.loads((DATA / "performances.json").read_text("utf-8"))
    events = json.loads((DATA / "events.json").read_text("utf-8"))
    top10 = json.loads((DATA / "top10.json").read_text("utf-8"))
    old_athletes = _old(args.base_ref, "athletes.json")
    old_perfs = _old(args.base_ref, "performances.json")
    if old_athletes is None or old_perfs is None:
        print(f"no committed data at {args.base_ref}; nothing to compare with")
        old_athletes, old_perfs = [], []

    errors: list[str] = []   # always fail
    drops: list[str] = []    # fail unless --allow-drops

    name = {a["athlete_id"]: f'{a.get("nickname") or a["first_name"]} {a["last_name"]}'
            for a in athletes}
    old_name = {a["athlete_id"]: f'{a.get("nickname") or a["first_name"]} {a["last_name"]}'
                for a in old_athletes}

    # ---- athletes ----------------------------------------------------------
    ids = set(name)
    gone_athletes = sorted(set(old_name) - ids)
    if gone_athletes:
        drops.append(f"{len(gone_athletes)} athlete(s) missing from athletes.json: " +
                     ", ".join(f"{old_name[i]} ({i})" for i in gone_athletes[:10]))
    new_athletes = sorted(ids - set(old_name))

    # ---- each result is sane (same checks as check_data.py) ---------------
    errors += performance_problems(athletes, perfs, events)

    for lst in top10:
        for e in lst["entries"]:
            for m in (e.get("members") or []) if lst.get("relay") else [e]:
                if m.get("athlete_id") is not None and m["athlete_id"] not in ids:
                    errors.append(f'top10.json: {lst["event_name"]} ({lst["gender"]}, '
                                  f'{lst["season"]}) links missing athlete {m["athlete_id"]}')

    # ---- what changed --------------------------------------------------------
    new_keys = {_key(p) for p in perfs}
    old_keys = {_key(p) for p in old_perfs}
    lost = old_keys - new_keys
    added = new_keys - old_keys

    old_count = Counter(k[0] for k in old_keys)
    lost_by = Counter(k[0] for k in lost)
    for aid, n in sorted(lost_by.items(), key=lambda x: -x[1]):
        if old_count[aid] >= 3 and n > old_count[aid] / 2:
            drops.append(f"{old_name.get(aid, aid)} ({aid}) lost {n} of {old_count[aid]} results")
    if len(lost) > MAX_TOTAL_DROPS:
        drops.append(f"{len(lost)} results disappeared (limit {MAX_TOTAL_DROPS})")
    # places: a result that had one and now hasn't
    old_place = {_key(p): p.get("place") for p in old_perfs if p.get("place") is not None}
    now_placed = {_key(p) for p in perfs if p.get("place") is not None}
    unplaced = [k for k in old_place if k in new_keys and k not in now_placed]
    if len(unplaced) > MAX_TOTAL_DROPS:
        drops.append(f"{len(unplaced)} results lost their place (limit {MAX_TOTAL_DROPS})")
    if old_perfs and len(perfs) < len(old_perfs) * (1 - MAX_SHRINK):
        drops.append(f"result count shrank {len(old_perfs)} -> {len(perfs)} "
                     f"(more than {MAX_SHRINK:.0%})")

    # ---- cross country (its own file, its own counts) -----------------------
    xc_path = DATA / "xc_results.json"
    xc = json.loads(xc_path.read_text("utf-8")) if xc_path.exists() else []
    old_xc = _old(args.base_ref, "xc_results.json") or []
    errors += xc_problems(athletes, xc)
    xc_new, xc_old = {_xc_key(r) for r in xc}, {_xc_key(r) for r in old_xc}
    drops += drop_problems(xc_old, xc_new, "XC results")
    xc_added = sorted(xc_new - xc_old, key=lambda k: (k[3], k[0]))

    # ---- summary -------------------------------------------------------------
    ev_name = {e["event_id"]: e["event_name"] for e in events}
    added_by = defaultdict(list)
    for k in sorted(added, key=lambda k: (k[3], k[0])):
        added_by[k[0]].append(k)

    lines = ["## Data refresh check", ""]
    lines.append(f"- athletes: {len(old_athletes)} -> {len(athletes)}"
                 + (f" (new: {', '.join(name[i] for i in new_athletes[:15])})" if new_athletes else ""))
    lines.append(f"- results: {len(old_perfs)} -> {len(perfs)} "
                 f"(+{len(added)} new, -{len(lost)} gone)")
    placed = sum(1 for p in perfs if p.get("place") is not None)
    lines.append(f"- with a place: {len(old_place)} -> {placed}")
    lines.append(f"- cross country results: {len(old_xc)} -> {len(xc)} "
                 f"(+{len(xc_added)} new, -{len(xc_old - xc_new)} gone)")
    if added_by:
        lines += ["", "### New results", ""]
        for aid, ks in sorted(added_by.items(), key=lambda x: name.get(x[0], "")):
            marks = "; ".join(f"{ev_name.get(k[1], k[1])} {k[4]:g} ({k[3]})" for k in ks[:6])
            more = f" … +{len(ks) - 6} more" if len(ks) > 6 else ""
            lines.append(f"- {name.get(aid, aid)}: {marks}{more}")
    if xc_added:
        lines += ["", "### New cross country results", ""]
        by = defaultdict(list)
        for k in xc_added:
            by[k[0]].append(k)
        for aid, ks in sorted(by.items(), key=lambda x: name.get(x[0], ""))[:40]:
            marks = "; ".join(f"{k[2]} {int(k[4] // 60)}:{k[4] % 60:04.1f} ({k[3]})" for k in ks[:4])
            more = f" … +{len(ks) - 4} more" if len(ks) > 4 else ""
            lines.append(f"- {name.get(aid, aid)}: {marks}{more}")
        if len(by) > 40:
            lines.append(f"- … and {len(by) - 40} more runners")
    if lost:
        lines += ["", "### Results no longer in the data", ""]
        for k in sorted(lost, key=lambda k: (old_name.get(k[0], ""), k[3]))[:30]:
            lines.append(f"- {old_name.get(k[0], k[0])}: {ev_name.get(k[1], k[1])} "
                         f"{k[4]:g} ({k[3]}, {'indoor' if k[2] == 'i' else 'outdoor'})")
        if len(lost) > 30:
            lines.append(f"- … and {len(lost) - 30} more")

    failed = errors + ([] if args.allow_drops else drops)
    if errors or drops:
        lines += ["", "### Problems", ""]
        lines += [f"- ERROR: {e}" for e in errors]
        lines += [f"- {'(allowed) ' if args.allow_drops else 'ERROR: '}{d}" for d in drops]
    lines += ["", "**Result: " + ("FAILED — nothing will be published**" if failed
                                    else "OK**")]
    report = "\n".join(lines)
    print(report)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as fh:
            fh.write(report + "\n")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
