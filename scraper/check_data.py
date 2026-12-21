"""Consistency checks across the committed data files. Exits 1 on any error.

    python scraper/check_data.py

Run on every push by .github/workflows/checks.yml (so a hand edit to
top10.json or one of the fix files is checked before anyone relies on it),
and by check_refresh.py during the data refresh. Needs the scraper deps
(requests, beautifulsoup4) because it reuses load.py's parsers.

Errors (fail):
- performances.json: unknown athlete or event, mark <= 0, bad or future date,
  season not i/o
- top10.json: an athlete_id that doesn't exist; an athlete on a list of the
  other gender; the same athlete twice on one list; a mark that can't be
  parsed; a rank that doesn't fit the marks (a rank must come after every
  better mark; tied marks may share a rank or be split, e.g. on misses)
- list_marks.csv: a row whose athlete doesn't exist, that no longer matches
  a top-10 entry, or that isn't in performances.json
- athlete_aliases.csv: an alias id still present in athletes.json, or a
  canonical id that isn't
- performance_owners.csv: an owner id that doesn't exist
- club_records / coaches / alumni: a linked athlete_id that doesn't exist
- qualifying_standards.json: an unknown event or a bad gender/season
- top10_exclusions.json: an unknown athlete or event (or for a relay, a bad
  gender), a bad season, or no reason
- relays.json: a meet without a date or season, a relay with a bad gender,
  an unknown relay event, a time that isn't plausible, or over 4 legs
- schedule.json / xc_schedule.json: a meet without a name, a bad or backwards date range, or an
  unknown team
- xc_results.json: unknown athlete, no meet id or distance, a bad or future
  date, or a time that's implausible for the distance (under 2:20 or over
  10:00 per km)
- xc_meets.json: a bad date, a race with a bad gender, a team row without a
  place

Warnings (printed, don't fail):
- a linked individual top-10 mark that isn't among the athlete's results in
  that event and season (a typo on the list, or a meet that's not on TFRRS:
  then add it to list_marks.csv)
- a top10_exclusions.json row that matches none of the athlete's results
- an XC result whose meet isn't in xc_meets.json yet (xc_meets.py fetches it
  next run), or a Stevens runner on a meet page whose id isn't an athlete
"""

from __future__ import annotations

import datetime as dt
import json
import os
import pathlib
import re
import sys
from collections import Counter
from datetime import date, timedelta

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from load import (  # noqa: E402  (reuse the loader's own parsers)
    ALIASES_CSV,
    LIST_MARKS_CSV,
    OWNERS_CSV,
    load_aliases,
    load_list_marks,
    load_owners,
    mark_key,
    parse_list_mark,
)

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _exists(name: str) -> bool:
    return (DATA / name).exists()


def _json(name: str):
    return json.loads((DATA / name).read_text("utf-8"))


def performance_problems(athletes: list[dict], perfs: list[dict], events: list[dict]) -> list[str]:
    """Bad values in performances.json (also used by check_refresh.py)."""
    ids = {a["athlete_id"] for a in athletes}
    event_ids = {e["event_id"] for e in events}
    latest_ok = (date.today() + timedelta(days=1)).isoformat()
    bad = Counter()
    for p in perfs:
        if p["athlete_id"] not in ids:
            bad["unknown athlete"] += 1
        if p["event_id"] not in event_ids:
            bad["unknown event"] += 1
        if not (isinstance(p["mark"], (int, float)) and p["mark"] > 0):
            bad["mark <= 0"] += 1
        if not (isinstance(p["date"], str) and _DATE.match(p["date"])):
            bad["bad date"] += 1
        elif p["date"] > latest_ok:
            bad["date in the future"] += 1
        if p["season"] not in ("i", "o"):
            bad["season not i/o"] += 1
    return [f"performances.json: {n} result(s) with {what}" for what, n in bad.items()]


_XC_KM = re.compile(r"^(\d+(?:\.\d+)?)(k|mile|m)$")


def xc_km(label: str) -> float | None:
    """'8k' -> 8.0, '4mile' -> 6.44, '3200m' -> 3.2; None when unreadable."""
    m = _XC_KM.match(label or "")
    if not m:
        return None
    n = float(m.group(1))
    return {"k": n, "mile": n * 1.609344, "m": n / 1000}[m.group(2)]


def xc_problems(athletes: list[dict], xc: list[dict]) -> list[str]:
    """xc_results.json rows that can't be right (shared with check_refresh.py)."""
    ids = {a["athlete_id"] for a in athletes}
    today = date.today() + timedelta(days=1)
    errors = []
    for r in xc:
        where = f"xc_results.json #{r.get('result_id')} (athlete {r.get('athlete_id')})"
        if r.get("athlete_id") not in ids:
            errors.append(f"{where}: unknown athlete")
        if not isinstance(r.get("meet_id"), int):
            errors.append(f"{where}: no meet id")
        km = xc_km(r.get("distance"))
        if km is None:
            errors.append(f"{where}: unreadable distance {r.get('distance')!r}")
        elif not isinstance(r.get("mark"), (int, float)) or not 140 <= r["mark"] / km <= 600:
            errors.append(f"{where}: implausible time {r.get('mark')!r} for {r['distance']}")
        try:
            if dt.date.fromisoformat(r.get("date") or "") > today:
                errors.append(f"{where}: date {r['date']} is in the future")
        except ValueError:
            errors.append(f"{where}: bad date {r.get('date')!r}")
    return errors


def check() -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []

    athletes = _json("athletes.json")
    perfs = _json("performances.json")
    events = _json("events.json")
    top10 = _json("top10.json")
    ids = {a["athlete_id"] for a in athletes}
    sex = {a["athlete_id"]: (a.get("sex") or "").lower() for a in athletes}
    hib = {e["event_id"]: e["higher_is_better"] for e in events}

    errors += performance_problems(athletes, perfs, events)

    # athlete -> event -> season -> mark keys, to find list marks in the data
    have: set[tuple] = {(p["athlete_id"], p["event_id"], p["season"], mark_key(p["mark"]))
                        for p in perfs}

    # ---- top10.json ----------------------------------------------------------
    on_list: set[tuple] = set()
    for lst in top10:
        where = f'top10.json {lst["event_name"]} ({lst["gender"]}, {lst["season"]})'
        if lst["gender"] not in ("m", "f") or lst["season"] not in ("indoor", "outdoor"):
            errors.append(f"{where}: bad gender/season")
            continue
        s = "i" if lst["season"] == "indoor" else "o"
        higher = False if lst.get("relay") else hib.get(lst["event_id"], False)
        if not lst.get("relay") and lst["event_id"] not in hib:
            errors.append(f"{where}: unknown event_id {lst['event_id']}")

        vals = []
        seen_ids: Counter = Counter()
        for e in lst["entries"]:
            try:
                v = float(parse_list_mark(e["mark"]))
            except Exception:
                errors.append(f'{where}: can\'t read mark {e.get("mark")!r} (#{e.get("rank")})')
                continue
            vals.append((e["rank"], v, e))
            people = (e.get("members") or []) if lst.get("relay") else [e]
            for m in people:
                aid = m.get("athlete_id")
                if aid is None:
                    continue
                if aid not in ids:
                    errors.append(f'{where}: #{e["rank"]} {m.get("name")} links missing athlete {aid}')
                elif sex.get(aid) and sex[aid] != lst["gender"]:
                    errors.append(f'{where}: #{e["rank"]} {m.get("name")} ({aid}) is on a '
                                  f'{"women" if lst["gender"] == "f" else "men"}\'s list')
                if not lst.get("relay"):
                    seen_ids[aid] += 1
        for aid, n in seen_ids.items():
            if n > 1:
                errors.append(f"{where}: athlete {aid} appears {n} times")

        for rank, v, e in vals:
            better = sum(1 for _, w, _ in vals if (w > v if higher else w < v))
            tied = sum(1 for _, w, _ in vals if w == v)
            if not (better + 1 <= rank <= better + tied):
                fit = f"#{better + 1}" if tied == 1 else f"#{better + 1}-{better + tied}"
                errors.append(f'{where}: #{rank} {e.get("name")} {e["mark"]} should be {fit} '
                              f"({better} better mark(s) on the list)")

        if lst.get("relay"):
            continue
        for rank, v, e in vals:
            aid = e.get("athlete_id")
            if aid is None:
                continue
            on_list.add((aid, lst["event_id"], s, e["mark"], e.get("date")))
            if (aid, lst["event_id"], s, mark_key(v)) not in have:
                warnings.append(f'{where}: #{rank} {e.get("name")} {e["mark"]} is not among '
                                f"their results (list typo, or a meet not on TFRRS: "
                                f"add it to list_marks.csv)")

    # ---- scraper fix files ----------------------------------------------------
    aliases = load_aliases(ALIASES_CSV)
    for alias, canon in aliases.items():
        if alias in ids:
            errors.append(f"athlete_aliases.csv: alias {alias} is still in athletes.json")
        if canon not in ids:
            errors.append(f"athlete_aliases.csv: canonical id {canon} isn't in athletes.json")

    for (_, link, _), owner in load_owners(OWNERS_CSV).items():
        if owner not in ids:
            errors.append(f"performance_owners.csv: owner {owner} isn't in athletes.json ({link})")

    list_rows = {(p["athlete_id"], p["event_id"], p["season"], mark_key(p["mark"]), p["date"])
                 for p in perfs if p.get("source") == "list"}
    for lm in load_list_marks(LIST_MARKS_CSV):
        aid = aliases.get(lm["athlete_id"], lm["athlete_id"])
        label = f'list_marks.csv: {lm["label"]} {lm["mark_text"]}'
        if aid not in ids:
            errors.append(f"{label}: athlete {aid} isn't in athletes.json")
            continue
        if (aid, lm["event_id"], lm["season"], lm["mark_text"], lm["date"]) not in on_list:
            errors.append(f"{label}: no longer matches a top-10 entry")
        key = (aid, lm["event_id"], lm["season"], mark_key(lm["mark"]), lm["date"])
        if key not in list_rows and (aid, lm["event_id"], lm["season"], mark_key(lm["mark"])) not in have:
            errors.append(f"{label}: not in performances.json (run load.py)")

    # ---- other hand-maintained files ----------------------------------------------
    for name in ("club_records.json", "coaches.json", "alumni.json"):
        for row in _json(name):
            aid = row.get("athlete_id")
            if aid is not None and aid not in ids:
                errors.append(f'{name}: {row.get("name")} links missing athlete {aid}')
            for asst in row.get("assistants") or []:  # coaches.json assistant chips
                aid = asst.get("athlete_id")
                if aid is not None and aid not in ids:
                    errors.append(f'{name}: assistant {asst.get("name")} links missing athlete {aid}')

    for q in _json("qualifying_standards.json"):
        if q["event_id"] not in hib or q["gender"] not in ("m", "f") or q["season"] not in ("indoor", "outdoor"):
            errors.append(f"qualifying_standards.json: bad row {q}")

    sched_meets = [("schedule.json", m) for m in _json("schedule.json").get("meets", [])]
    if _exists("xc_schedule.json"):
        sched_meets += [("xc_schedule.json", m) for m in _json("xc_schedule.json").get("meets", [])]
    for file, m in sched_meets:
        where = f'{file}: {m.get("name")!r} {m.get("start")}'
        try:
            start, end = (dt.date.fromisoformat(m[k]) for k in ("start", "end"))
            if end < start or (end - start).days > 4:
                errors.append(f"{where}: dates {m['start']}..{m['end']} look wrong")
        except (KeyError, TypeError, ValueError):
            errors.append(f"{where}: bad start/end date")
        if not m.get("name"):
            errors.append(f"{where}: no name")
        if not m.get("teams") or not set(m["teams"]) <= {"m", "f"}:
            errors.append(f"{where}: bad teams {m.get('teams')!r}")
        if any(r.get("team") not in ("m", "f") or not r.get("url") for r in m.get("recaps", [])):
            errors.append(f"{where}: bad recap link")

    relays = [
        {**r, "season": m["season"], "date": m["date"]}
        for m in _json("relays.json").values() for r in m["relays"]
    ]
    for x in _json("top10_exclusions.json"):
        if "relay" in x:  # a relay time: relay + gender, no athlete
            where = f'top10_exclusions.json: {x.get("gender")} {x.get("relay")}'
            if x.get("gender") not in ("m", "f"):
                errors.append(f"{where}: bad gender {x.get('gender')!r}")
            if x.get("season") not in ("indoor", "outdoor"):
                errors.append(f'{where}: bad season {x.get("season")!r}')
            if not x.get("reason"):
                errors.append(f"{where}: give a reason")
            if not any(
                r["event"] == x["relay"] and r["gender"] == x.get("gender")
                and r["season"] == (x.get("season") or "?")[0]
                and ("mark" not in x or abs(r["mark"] - x["mark"]) < 0.005)
                and ("date" not in x or r["date"] == x["date"])
                for r in relays
            ):
                warnings.append(f"{where}: matches none of the relays")
            continue
        where = f'top10_exclusions.json: {x.get("athlete_id")} event {x.get("event_id")}'
        if x.get("athlete_id") not in ids:
            errors.append(f"{where}: athlete isn't in athletes.json")
        if x.get("event_id") not in hib:
            errors.append(f"{where}: unknown event")
        if x.get("season") not in ("indoor", "outdoor"):
            errors.append(f'{where}: bad season {x.get("season")!r}')
        if not x.get("reason"):
            errors.append(f"{where}: give a reason")
        if not any(
            p["athlete_id"] == x.get("athlete_id") and p["event_id"] == x.get("event_id")
            and p["season"] == (x.get("season") or "?")[0]
            and ("mark" not in x or abs(p["mark"] - x["mark"]) < 0.005)
            and ("date" not in x or p["date"] == x["date"])
            for p in perfs
        ):
            warnings.append(f"{where}: matches none of the athlete's results")

    # relays.json (scraper/relays.py): what the site reads has to make sense.
    # Each relay's fastest plausible time, so a decoy cell or a split read as
    # the mark is caught (4x100 world record ~36.8 s).
    floors = {"4x100 Relay": 36, "4x200 Relay": 76, "4x400 Relay": 170,
              "4x800 Relay": 410, "Distance Medley Relay": 540,
              "4x440 Relay": 170, "4x880 Relay": 410,  # yards, on old meets
              "Sprint Medley Relay": 180,  # 200-200-400-800 on the meets so far
              "4x1500 Relay": 850, "4x1600 Relay": 900, "4xMile Relay": 900}
    for mid, m in _json("relays.json").items():
        where = f"relays.json: meet {mid}"
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", m.get("date") or ""):
            errors.append(f"{where}: bad date {m.get('date')!r}")
        if m.get("season") not in ("i", "o"):
            errors.append(f"{where}: bad season {m.get('season')!r}")
        for r in m.get("relays", []):
            w = f"{where} {r.get('gender')} {r.get('event')}"
            if r.get("gender") not in ("m", "f"):
                errors.append(f"{w}: bad gender")
            floor = floors.get(r.get("event"))
            if floor is None and "Shuttle" not in (r.get("event") or ""):
                errors.append(f"{w}: unknown relay event")
            if not isinstance(r.get("mark"), (int, float)) or r["mark"] < (floor or 30) \
                    or r["mark"] > (floor or 30) * 2.5:
                errors.append(f"{w}: implausible time {r.get('mark')!r}")
            if len(r.get("legs", [])) > 4:
                errors.append(f"{w}: {len(r['legs'])} legs")

    # Cross country (scraper/load.py, scraper/xc_meets.py).
    xc = _json("xc_results.json") if _exists("xc_results.json") else []
    errors += xc_problems(athletes, xc)
    meets = _json("xc_meets.json") if _exists("xc_meets.json") else {}
    missing = sorted({r["meet_id"] for r in xc if str(r.get("meet_id")) not in meets})
    if missing:
        warnings.append(f"xc_meets.json: {len(missing)} XC meet(s) not fetched yet "
                        f"({', '.join(map(str, missing[:8]))}{' …' if len(missing) > 8 else ''})")
    ids = {a["athlete_id"] for a in athletes}
    unknown = set()
    for mid, m in meets.items():
        where = f"xc_meets.json: meet {mid}"
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", m.get("date") or ""):
            errors.append(f"{where}: bad date {m.get('date')!r}")
        for r in m.get("races", []):
            if r.get("sex") not in ("m", "f"):
                errors.append(f"{where} {r.get('title')!r}: bad gender {r.get('sex')!r}")
            if any(t.get("place") is None for t in r.get("teams", [])):
                errors.append(f"{where} {r.get('title')!r}: a team row has no place")
            unknown |= {x["athlete_id"] for x in r.get("runners", [])
                        if x.get("athlete_id") and x["athlete_id"] not in ids}
    if unknown:
        warnings.append(f"xc_meets.json: {len(unknown)} Stevens runner id(s) on meet pages aren't "
                        f"athletes (xc_meets.py --add-runners): "
                        f"{', '.join(map(str, sorted(unknown)[:8]))}{' …' if len(unknown) > 8 else ''}")

    return errors, warnings


def main() -> int:
    errors, warnings = check()
    in_actions = os.environ.get("GITHUB_ACTIONS") == "true"
    for w in warnings:
        print(f"::warning::{w}" if in_actions else f"warning: {w}")
    for e in errors:
        print(f"::error::{e}" if in_actions else f"ERROR: {e}")
    print(f"\n{len(errors)} error(s), {len(warnings)} warning(s)")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
