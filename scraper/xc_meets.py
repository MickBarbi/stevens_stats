"""Stevens cross country meets: team scores, read from TFRRS meet pages.

    python xc_meets.py                  # fetch only meets not in the file yet
    python xc_meets.py --limit 5        # first 5 to fetch (smoke test)
    python xc_meets.py --meet 26485     # re-fetch one meet (after a TFRRS fix)
    python xc_meets.py --workers 4      # backfill: several meets at a time
    python xc_meets.py --add-runners    # also add unknown Stevens runners to
                                        #   data/roster_raw.csv (pre-roster years)

Athlete pages give each runner's time and place (history.py); the team side
of a race only exists on the meet page. For every XC meet in xc_results.json
this opens /results/xc/<id>/ and keeps, per race (a meet can have several per
gender: "Open Men", "Invitational Men"):

    title     the race heading as TFRRS writes it
    sex       "m" | "f"
    distance  the label in the heading's parentheses ("8k", "6k", ...)
    teams     every scored team: place, name, score, stevens (true/false)
    stevens   Stevens' row or null: place, score, total and average time,
              and the team-scoring places of runners 1-7
    runners   Stevens finishers: athlete_id (aliases applied; null when
              TFRRS doesn't link one), name, place, time (seconds; null for
              DNF), team_place (the SCORE column: their place among scoring
              teams, null when they don't score), class year, and status
              (TFRRS's "DNF"/"DNS" when there's no time)

plus the meet's name, date (last day) and venue (the header text as TFRRS
has it, typos and all; null on old meets).

Reads   ../data/xc_results.json    (the meet ids)
        athlete_aliases.csv         (old TFRRS ids -> the profile they merge into)
        xc_courses.csv              (meet id -> course; re-applied every run)
        xc_status.csv               (a runner's real DNF/DNS; re-applied every run)
Writes  ../data/xc_meets.json      {meet_id: {...}}

Like relays.json, the file is a committed cache: a meet is fetched once. A meet
whose page fails is left out so the next run tries again. `course` is filled
from xc_courses.csv on every run (no fetching), and the run lists meets with
no course yet, with their venue text as a hint. Each runner's `athlete_id` is
also worked out again every run from their TFRRS id, through
performance_owners.csv (a shared id: who that time really belongs to) and
athlete_aliases.csv, so a newly confirmed pair or owner fix reaches the
cached meets without fetching them again.

Stevens is the team whose link is a Stevens XC team page
(/teams/xc/NJ_college_[mf]_Stevens.html); the name alone would also match
"Wis.-Stevens Point" or "Stevenson".

--add-runners: a Stevens runner on a meet page whose TFRRS id isn't in
data/roster_raw.csv (an XC runner from before TFRRS has rosters, 2012) is
appended to it with sport=xc, so `history.py --missing` picks up their page.
Their own pages may lead to more meets; repeat until it adds no one.
"""

from __future__ import annotations

import argparse
import csv
import json
import pathlib
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

import tfrrs
from load import (ALIASES_CSV, OWNERS_CSV, XC_DISTANCES_CSV, load_aliases, load_owners,
                  load_xc_distances, mark_key, owner_link)

HERE = pathlib.Path(__file__).resolve().parent
SITE_DIR = HERE.parent / "data"
RESULTS = SITE_DIR / "xc_results.json"
OUT = SITE_DIR / "xc_meets.json"
COURSES_CSV = HERE / "xc_courses.csv"
STATUS_CSV = HERE / "xc_status.csv"
ROSTER = HERE / "data" / "roster_raw.csv"

_STEVENS_TEAM = re.compile(r"/teams/xc/NJ_college_([mf])_Stevens\.html", re.I)
_ANY_TEAM = re.compile(r"/teams/xc/[A-Z]{2}_college_([mf])_", re.I)
_ATHLETE_ID = re.compile(r"/athletes/(\d+)")
_LABEL = re.compile(r"\(([^()]*)\)\s*(?:Top\s*↑?)?")
_WS = re.compile(r"\s+")


def _text(tag) -> str:
    return _WS.sub(" ", tag.get_text(" ", strip=True)).strip() if tag else ""


def _int(s: str) -> int | None:
    s = s.strip()
    return int(s) if s.isdigit() else None


def meet_header(soup) -> tuple[str | None, str | None, str | None]:
    """(name, ISO date, venue) from the meet page header."""
    name = _text(soup.find("h3")) or None
    date = venue = None
    head = soup.select_one(".panel-second-title")
    cells = [_text(d) for d in head.select("div.inline-block")] if head else []
    if cells:
        date = tfrrs.parse_meet_date(cells[0])
    if len(cells) > 1 and cells[1]:
        venue = cells[1]
    return name, date, venue


def _sex(title: str, table) -> str | None:
    t = title.lower()
    if re.search(r"\b(women|womens|women's|girls|female)\b", t):
        return "f"
    if re.search(r"\b(men|mens|men's|boys|male)\b", t):
        return "m"
    a = table.find("a", href=_ANY_TEAM)  # fall back on the teams' pages
    return _ANY_TEAM.search(a["href"]).group(1).lower() if a else None


def _cols(table) -> dict[str, int]:
    head = table.find("tr")
    return {_text(c).upper(): i for i, c in enumerate(head.find_all(["th", "td"]))} if head else {}


def _cell(tds, cols: dict[str, int], name: str) -> str:
    i = cols.get(name)
    return _text(tds[i]) if i is not None and i < len(tds) else ""


def parse_team_table(table) -> tuple[list[dict], dict | None]:
    cols = _cols(table)
    teams, stevens = [], None
    for tr in table.find_all("tr")[1:]:
        tds = tr.find_all("td")
        if len(tds) < 3:
            continue
        link = tds[cols.get("TEAM", 1)].find("a", href=True)
        is_stevens = bool(link and _STEVENS_TEAM.search(link["href"]))
        row = {
            "place": _int(_cell(tds, cols, "PL")),
            "team": _cell(tds, cols, "TEAM"),
            "score": _int(_cell(tds, cols, "SCORE")),
            "stevens": is_stevens,
        }
        teams.append(row)
        if is_stevens:
            stevens = {
                "place": row["place"],
                "score": row["score"],
                "total_time": _cell(tds, cols, "TOTAL TIME") or None,
                "avg_time": _cell(tds, cols, "AVG. TIME") or None,
                "scorers": [_int(_cell(tds, cols, str(n))) for n in range(1, 8)
                            if str(n) in cols],
            }
    return teams, stevens


def parse_individual_table(table, aliases: dict[int, int]) -> tuple[list[dict], int]:
    """(Stevens runners, number of finishers: rows with a place and a time,
    so entrants who didn't start or finish aren't counted)."""
    cols = _cols(table)
    team_i = cols.get("TEAM")
    runners, n = [], 0
    for tr in table.find_all("tr")[1:]:
        tds = tr.find_all("td")
        if len(tds) < 4:
            continue
        if _int(_cell(tds, cols, "PL")) and tfrrs.parse_mark(_cell(tds, cols, "TIME")) is not None:
            n += 1
        link = tds[team_i].find("a", href=True) if team_i is not None and team_i < len(tds) else None
        if not (link and _STEVENS_TEAM.search(link["href"])):
            continue
        name_i = cols.get("NAME", 1)
        a = tds[name_i].find("a", href=_ATHLETE_ID) if name_i < len(tds) else None
        aid = int(_ATHLETE_ID.search(a["href"]).group(1)) if a else None
        time = tfrrs.parse_mark(_cell(tds, cols, "TIME"))
        place = _int(_cell(tds, cols, "PL"))
        runners.append({
            "athlete_id": aliases.get(aid, aid) if aid else None,
            "tfrrs_id": aid,
            "name": _cell(tds, cols, "NAME"),
            "place": place if place else None,  # DNF rows say 0
            "time": float(time) if time is not None else None,
            # TFRRS's word when there's no time ("DNF", "DNS"): entrants who
            # never started are listed too, so only "DNF" is a DNF
            "status": None if time is not None else (_cell(tds, cols, "TIME").upper() or None),
            "team_place": _int(_cell(tds, cols, "SCORE")),
            "year": _cell(tds, cols, "YEAR") or None,
        })
    return runners, n


def parse_meet(soup, aliases: dict[int, int]) -> dict:
    name, date, venue = meet_header(soup)
    races: dict[str, dict] = {}
    for table in soup.find_all("table"):
        h3 = table.find_previous("h3")
        heading = _text(h3)
        kind = "team" if " Team Results" in heading else (
            "ind" if " Individual Results" in heading else None)
        if kind is None:
            continue
        title = heading.split(" Team Results")[0].split(" Individual Results")[0].strip()
        m = _LABEL.search(heading)
        race = races.setdefault(title, {
            "title": title,
            "sex": _sex(title, table),
            "distance": tfrrs.xc_distance_label(m.group(1)) or m.group(1) if m else None,
            "teams": [],
            "stevens": None,
            "finishers": 0,
            "runners": [],
        })
        if kind == "team":
            race["teams"], race["stevens"] = parse_team_table(table)
        else:
            race["runners"], race["finishers"] = parse_individual_table(table, aliases)
    return {
        "meet": name,
        "date": date,
        "venue": venue,
        "course": None,
        # only races Stevens ran in; the rest of a big meet isn't needed
        "races": [r for r in races.values() if r["stevens"] or r["runners"]],
    }


def load_courses(path: pathlib.Path) -> dict[str, str]:
    """meet id -> course name, from xc_courses.csv (`meet_id,course,note`)."""
    out: dict[str, str] = {}
    if not path.exists():
        return out
    rows = (ln for ln in path.read_text("utf-8").splitlines() if ln.strip() and not ln.startswith("#"))
    for r in csv.DictReader(rows, fieldnames=["meet_id", "course", "note"]):
        if r["meet_id"].strip().isdigit() and (r["course"] or "").strip():
            out[r["meet_id"].strip()] = r["course"].strip()
    return out


def load_statuses(path: pathlib.Path) -> dict[tuple[str, int], str]:
    """(meet id, TFRRS id) -> status, from xc_status.csv (`meet_id,tfrrs_id,status,note`)."""
    out: dict[tuple[str, int], str] = {}
    if not path.exists():
        return out
    rows = (ln for ln in path.read_text("utf-8").splitlines() if ln.strip() and not ln.startswith("#"))
    for r in csv.DictReader(rows, fieldnames=["meet_id", "tfrrs_id", "status", "note"]):
        mid, tid, st = r["meet_id"].strip(), (r["tfrrs_id"] or "").strip(), (r["status"] or "").strip().upper()
        if mid.isdigit() and tid.isdigit() and st:
            out[(mid, int(tid))] = st
    return out


def add_runners(meets: dict[str, dict], roster: pathlib.Path) -> int:
    """Append Stevens runners with unknown TFRRS ids to roster_raw.csv (sport=xc)."""
    if not roster.exists():
        sys.exit(f"missing {roster} (run roster.py or seed_cache.py first)")
    with roster.open(encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        fields = list(reader.fieldnames or [])
        rows = list(reader)
    known = {int(r["athlete_id"]) for r in rows if r.get("athlete_id")}
    for col in ("sport", "xc_active"):
        if col not in fields:
            fields.append(col)
    new: dict[int, dict] = {}
    for meet in meets.values():
        for race in meet["races"]:
            for r in race["runners"]:
                tid = r["tfrrs_id"]
                if not tid or tid in known or tid in new or r["athlete_id"] in known:
                    continue
                first, _, last = r["name"].partition(" ")
                new[tid] = {"athlete_id": tid, "first_name": first, "last_name": last,
                            "class_year": r["year"] or "", "sex": (race["sex"] or "").upper(),
                            "active": 0, "sport": "xc", "xc_active": ""}
    if new:
        with roster.open("w", newline="", encoding="utf-8") as fh:
            w = csv.DictWriter(fh, fieldnames=fields)
            w.writeheader()
            w.writerows(rows)
            w.writerows(new.values())
        for r in new.values():
            print(f"  + {r['athlete_id']} {r['first_name']} {r['last_name']}")
    return len(new)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int, help="fetch at most N meets")
    ap.add_argument("--meet", action="append", default=[], help="re-fetch this meet id")
    ap.add_argument("--all", action="store_true",
                    help="re-fetch every meet (after a parser change)")
    ap.add_argument("--workers", type=int, default=1, help="meets fetched at once")
    ap.add_argument("--add-runners", action="store_true",
                    help="append unknown Stevens runners to data/roster_raw.csv")
    args = ap.parse_args(argv)

    aliases = load_aliases(ALIASES_CSV)
    meets: dict[str, dict] = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {}
    results = json.loads(RESULTS.read_text("utf-8")) if RESULTS.exists() else []
    wanted = sorted({str(r["meet_id"]) for r in results if r.get("meet_id")}, key=int)
    todo = list(dict.fromkeys([m for m in wanted if args.all or m not in meets] + args.meet))
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(wanted)} XC meets in xc_results.json; {len(meets)} cached; fetching {len(todo)}")

    lock = threading.Lock()
    failed: list[str] = []

    def one(mid: str) -> None:
        soup = tfrrs.fetch(f"{tfrrs.TFRRS_BASE}/results/xc/{mid}/")
        if soup is None:
            with lock:
                failed.append(mid)
            return
        meet = parse_meet(soup, aliases)
        with lock:
            meets[mid] = meet
            n = sum(len(r["runners"]) for r in meet["races"])
            print(f"  {mid} {meet['date']} {meet['meet']}: {len(meet['races'])} race(s), "
                  f"{n} Stevens runner(s)")

    if args.workers > 1:
        with ThreadPoolExecutor(args.workers) as ex:
            list(ex.map(one, todo))
    else:
        for mid in todo:
            one(mid)

    courses = load_courses(COURSES_CSV)
    owners = load_owners(OWNERS_CSV)
    distances = load_xc_distances(XC_DISTANCES_CSV)
    statuses = load_statuses(STATUS_CSV)
    for mid, meet in meets.items():
        meet["course"] = courses.get(mid)
        link = owner_link(f"/results/xc/{mid}/")
        for race in meet["races"]:
            # xc_distances.csv; TFRRS's own label is kept beside a corrected one
            # so the fix is re-applied (or undone) cleanly on cached meets
            label = race.pop("tfrrs_distance", None) or race["distance"]
            race["distance"] = distances.get((mid, label), label)
            if race["distance"] != label:
                race["tfrrs_distance"] = label
            for r in race["runners"]:
                tid = r.get("tfrrs_id")
                if not tid:
                    continue
                # xc_status.csv; TFRRS's own status is kept beside a fix
                tfrrs_status = r.pop("tfrrs_status", None) or r.get("status")
                fix = statuses.get((mid, tid)) if r["time"] is None else None
                r["status"] = fix or tfrrs_status
                if fix and fix != tfrrs_status:
                    r["tfrrs_status"] = tfrrs_status
                owner = owners.get((tid, link, mark_key(r["time"]))) if r["time"] else None
                aid = owner or tid
                r["athlete_id"] = aliases.get(aid, aid)
    OUT.write_text(json.dumps(dict(sorted(meets.items(), key=lambda kv: int(kv[0]))),
                              ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"wrote {len(meets)} meets -> {OUT}")

    unmapped = [(m, meets[m]) for m in meets if not meets[m]["course"]]
    if unmapped:
        print(f"\n{len(unmapped)} meet(s) with no course in xc_courses.csv yet:")
        for mid, m in unmapped[:40]:
            print(f"  {mid},  # {m['date']} {m['meet']} | {m['venue'] or 'no venue'}")
        if len(unmapped) > 40:
            print(f"  … and {len(unmapped) - 40} more")

    if args.add_runners:
        n = add_runners(meets, ROSTER)
        print(f"\n{n} unknown Stevens runner(s) added to {ROSTER.name}"
              + (" — run history.py --missing, then load.py and this again" if n else ""))
    if failed:
        print(f"failed: {' '.join(failed)} (tried again next run)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
