"""Turn the scraped CSVs into the data the website ships.

Reads   data/roster_raw.csv        (from roster.py)
        data/performances_raw.csv   (from history.py)
        athlete_aliases.csv, performance_owners.csv, meet_seasons.csv,
        list_marks.csv
                                    (hand-maintained fixes; see README.md)

Writes  ../data/athletes.json       what the static site imports at build time
        ../data/events.json
        ../data/performances.json   (track)
        ../data/xc_results.json     (cross country: season "x" rows of the cache)
        (../data/qualifying_standards.json and ../data/blog_posts.json are
         hand-maintained; created empty here only if missing)

        data/athletes.csv  data/events.csv  data/performances.csv
        (the same rows as CSV, for the optional SQL Server path below)

There is no separate "bests" table. A career best is just a performances row
with the matching is_*_best flag set, recomputed from the full list each run.

Hand-maintained athlete fields (nickname, bio, image_path, graduation_year,
awards) are preserved across re-scrapes; athletes no longer on the roster are
kept in athletes.json with "active": false.

Optional direct load into a SQL Server database (see prisma/schema.prisma):

    python load.py --push
        # connection from $STEVENS_DATABASE_URL (a Prisma sqlserver:// URL) or
        # the $STEVENS_DB_* vars. MERGEs Events/Athletes/Performances.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import pathlib
import re
import sys
from collections import defaultdict
from datetime import date
from decimal import Decimal

import tfrrs

DATA_DIR = pathlib.Path(__file__).resolve().parent / "data"
SITE_DATA_DIR = pathlib.Path(__file__).resolve().parent.parent / "data"
ALIASES_CSV = pathlib.Path(__file__).resolve().parent / "athlete_aliases.csv"
OWNERS_CSV = pathlib.Path(__file__).resolve().parent / "performance_owners.csv"
LIST_MARKS_CSV = pathlib.Path(__file__).resolve().parent / "list_marks.csv"
MEET_SEASONS_CSV = pathlib.Path(__file__).resolve().parent / "meet_seasons.csv"
XC_DISTANCES_CSV = pathlib.Path(__file__).resolve().parent / "xc_distances.csv"
_MEET_ID = re.compile(r"/results/(?:xc/)?(\d+)/")

# Athlete fields the scraper owns vs. fields a human edits through/for the site.
_SCRAPED_ATHLETE_FIELDS = ("first_name", "last_name", "year", "sex", "active")
_MANUAL_ATHLETE_DEFAULTS = {
    "nickname": None,
    "bio": None,
    "image_path": None,
    "graduation_year": None,
    "awards": [],
    # for former athletes only: "graduated" | "left" | "transferred" (or null).
    # `active` is set by the scrape; `status` is hand-maintained here.
    "status": None,
    # set to an int to override the class year TFRRS reports (e.g. a 5th-year
    # TFRRS still lists as SO-2). null = use the scraped value.
    "year_override": None,
    # true/false to override the `active` flag the scrape computes. For when
    # TFRRS's team page lags the official stevensducks.com roster (e.g. an
    # athlete on this season's Stevens roster TFRRS hasn't re-added yet).
    # null = use the scraped value.
    "active_override": None,
    # transferred athletes only: clip results to the window they actually
    # competed for Stevens. ISO dates; either/both may be null. Marks dated
    # before `results_from` or after `results_through` are their time at
    # another school and get dropped by load_performances().
    "results_from": None,
    "results_through": None,
}

_CENTS = Decimal("0.01")
_FLAGS = ("is_personal_best", "is_collegiate_best", "is_overall_best", "is_season_best")


def mark_key(value) -> str:
    """Canonical 2-dp string for a mark, so scraped Decimals and values read
    back from a Decimal(10,2) column compare equal (e.g. 4321 vs 4321.00)."""
    return str(Decimal(value).quantize(_CENTS))


# ---------------------------------------------------------------------------
# roster_raw -> athletes
# ---------------------------------------------------------------------------
_YEAR_PREFIX = {"FR": 1, "SO": 2, "JR": 3, "SR": 4, "GR": 5, "5T": 5}


def class_year_to_int(token: str | None) -> int:
    """'SR-4' -> 4, 'FR-1' -> 1, '' -> 1."""
    if not token:
        return 1
    token = token.strip().upper()
    if "-" in token:
        tail = token.split("-", 1)[1].strip()
        if tail.isdigit():
            return int(tail)
    return _YEAR_PREFIX.get(token[:2], 1)


def load_aliases(path: pathlib.Path) -> dict[int, int]:
    """alias athlete_id -> canonical athlete_id, with chains resolved.

    File is `alias_id,canonical_id,note` per line; '#' and blank lines ignored.
    """
    raw: dict[int, int] = {}
    if path.exists():
        with path.open(encoding="utf-8") as fh:
            for ln in fh:
                ln = ln.split("#", 1)[0].strip()
                if not ln:
                    continue
                parts = [p.strip() for p in ln.split(",")]
                if len(parts) < 2 or not parts[0].isdigit() or not parts[1].isdigit():
                    print(f"  note: ignoring malformed alias line: {ln!r}")
                    continue
                raw[int(parts[0])] = int(parts[1])

    resolved: dict[int, int] = {}
    for alias in raw:
        seen = {alias}
        cur = raw[alias]
        while cur in raw and cur not in seen:
            seen.add(cur)
            cur = raw[cur]
        if cur in raw:
            sys.exit(f"alias cycle through {alias} in {path.name}")
        resolved[alias] = cur
    return resolved


_XC_MEET = re.compile(r"/results/xc/(\d+)")


def owner_link(link: str) -> str:
    """The result link as performance_owners.csv keys it. An XC result's link
    is the meet page, written with or without the meet's name
    (/results/xc/26485/MAC_Champs vs /results/xc/26485/), so it's cut back
    to the meet id; track links are used as they are."""
    m = _XC_MEET.search(link or "")
    return f"{tfrrs.TFRRS_BASE}/results/xc/{m.group(1)}/" if m else (link or "").strip()


def load_owners(path: pathlib.Path) -> dict[tuple[int, str, str], int]:
    """(tfrrs_athlete_id, result_link, mark_key) -> owner athlete_id.

    For results TFRRS files under someone else's id (see performance_owners.csv).
    Keyed on the result page *and* the mark, since one page can hold several
    people's rows under the same shared id.
    """
    out: dict[tuple[int, str, str], int] = {}
    if not path.exists():
        return out
    lines = [ln for ln in path.read_text("utf-8").splitlines()
             if ln.strip() and not ln.lstrip().startswith("#")]
    for r in csv.DictReader(lines):
        key = (int(r["tfrrs_athlete_id"]), owner_link(r["result_link"]),
               mark_key(Decimal(r["mark"])))
        if key in out and out[key] != int(r["owner_id"]):
            sys.exit(f"conflicting owners for {key} in {path.name}")
        out[key] = int(r["owner_id"])
    return out


def load_meet_seasons(path: pathlib.Path) -> dict[str, str]:
    """meet id -> "i"/"o" for meets TFRRS files under the wrong season."""
    if not path.exists():
        return {}
    with path.open(encoding="utf-8") as fh:
        lines = [ln for ln in fh if not ln.lstrip().startswith("#")]
    out: dict[str, str] = {}
    for r in csv.DictReader(lines):
        season = r["season"].strip()
        if season not in ("i", "o"):
            sys.exit(f"{path.name}: season must be i or o, got {season!r} ({r})")
        out[r["meet_id"].strip()] = season
    return out


def load_xc_distances(path: pathlib.Path) -> dict[tuple[str, str], str]:
    """(XC meet id, TFRRS label) -> the race's real distance (xc_distances.csv)."""
    if not path.exists():
        return {}
    with path.open(encoding="utf-8") as fh:
        lines = [ln for ln in fh if not ln.lstrip().startswith("#")]
    out: dict[tuple[str, str], str] = {}
    for r in csv.DictReader(lines):
        fixed = r["distance"].strip()
        if xc_km(fixed) is None:
            sys.exit(f"{path.name}: unreadable distance {fixed!r} ({r})")
        out[(r["meet_id"].strip(), r["tfrrs"].strip())] = fixed
    return out


def load_athletes(roster_csv: pathlib.Path, aliases: dict[int, int]) -> list[dict]:
    if not roster_csv.exists():
        sys.exit(f"missing {roster_csv} (run roster.py)")
    merged: dict[int, dict] = {}
    with roster_csv.open(encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            active = str(row.get("active", "1")).strip().lower() not in (
                "0",
                "false",
                "no",
                "",
            )
            aid = int(row["athlete_id"])
            cid = aliases.get(aid, aid)
            rec = {
                "athlete_id": cid,
                "first_name": row["first_name"].strip()[:50],
                "last_name": row["last_name"].strip()[:50],
                "year": class_year_to_int(row.get("class_year")),
                "sex": (row.get("sex") or "").strip()[:1] or None,
                "active": active,
                # only ever on an XC roster (roster.py); see mark_xc_only()
                "xc_roster_only": (row.get("sport") or "").strip() == "xc",
            }
            cur = merged.get(cid)
            if cur is None:
                merged[cid] = rec
            else:
                # fold a duplicate profile in: keep the senior-most row, OR active.
                # A track profile always beats an XC-only one (its name and
                # class year stay what the track pages say), whatever the years.
                cur["active"] = cur["active"] or rec["active"]
                track_beats_xc = cur["xc_roster_only"] and not rec["xc_roster_only"]
                xc_loses = rec["xc_roster_only"] and not cur["xc_roster_only"]
                cur["xc_roster_only"] = cur["xc_roster_only"] and rec["xc_roster_only"]
                if track_beats_xc or (not xc_loses and rec["year"] > cur["year"]):
                    rec["active"] = cur["active"]
                    rec["xc_roster_only"] = cur["xc_roster_only"]
                    merged[cid] = rec
    return list(merged.values())


# ---------------------------------------------------------------------------
# performances_raw -> performances (deduped, with a stable performance_id)
# ---------------------------------------------------------------------------
def load_result_windows(
    existing_path: pathlib.Path, aliases: dict[int, int]
) -> dict[int, tuple[str | None, str | None]]:
    """canonical athlete_id -> (results_from, results_through) for the transfers
    who have one set in athletes.json. Used to clip a transfer's results to the
    span they actually competed for Stevens."""
    windows: dict[int, tuple[str | None, str | None]] = {}
    if not existing_path.exists():
        return windows
    try:
        rows = json.loads(existing_path.read_text("utf-8"))
    except (json.JSONDecodeError, TypeError):
        return windows
    for a in rows:
        aid = a.get("athlete_id")
        if aid is None:
            continue
        lo, hi = a.get("results_from"), a.get("results_through")
        if not lo and not hi:
            continue
        canon = aliases.get(aid, aid)
        ex_lo, ex_hi = windows.get(canon, (None, None))
        windows[canon] = (ex_lo or lo, ex_hi or hi)
    return windows


def load_performances(
    perf_csv: pathlib.Path,
    known_athletes: set[int],
    aliases: dict[int, int],
    windows: dict[int, tuple[str | None, str | None]] | None = None,
    owners: dict[tuple[int, str, str], int] | None = None,
    meet_seasons: dict[str, str] | None = None,
) -> list[dict]:
    if not perf_csv.exists():
        sys.exit(f"missing {perf_csv} (run history.py)")
    windows = windows or {}
    owners = owners or {}
    owned_ids = {k[0] for k in owners}
    reassigned = 0
    meet_seasons = meet_seasons or {}
    reseasoned = 0

    seen: set[tuple] = set()
    rows: list[dict] = []
    dropped_unknown = 0
    dropped_ids: set[int] = set()
    dropped_window = 0
    dropped_window_ids: set[int] = set()
    with perf_csv.open(encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            athlete_id = int(r["athlete_id"])
            if athlete_id in owned_ids:  # a shared TFRRS id: move the row to its owner
                owner = owners.get((athlete_id, owner_link(r.get("result_link") or ""),
                                    mark_key(Decimal(r["mark"]))))
                if owner is not None:
                    athlete_id = owner
                    reassigned += 1
            athlete_id = aliases.get(athlete_id, athlete_id)
            if known_athletes and athlete_id not in known_athletes:
                dropped_unknown += 1
                dropped_ids.add(athlete_id)
                continue
            season = r["season"].strip()[:1]
            distance = (r.get("distance") or "").strip() or None
            if season == "x":
                # Cross country: no event id; the race label stands in for it.
                # (meet_seasons.csv is track only: XC meet ids are their own
                # numbering, so a track meet's id can match an XC one.)
                if not distance:
                    continue
                event_id = None
            else:
                event_id = int(r["event_id"])
            mark = Decimal(r["mark"]).quantize(_CENTS)
            if meet_seasons and season != "x":
                m = _MEET_ID.search(r.get("result_link") or "")
                fixed = meet_seasons.get(m.group(1)) if m else None
                if fixed and fixed != season:
                    season = fixed
                    reseasoned += 1
            d = r["date"].strip()
            win = windows.get(athlete_id)
            if win and ((win[0] and d < win[0]) or (win[1] and d > win[1])):
                dropped_window += 1
                dropped_window_ids.add(athlete_id)
                continue
            key = (athlete_id, event_id or distance, mark_key(mark), season, d)
            if key in seen:
                continue
            seen.add(key)
            row = {
                "athlete_id": athlete_id,
                "event_id": event_id,
                "mark": mark,
                "season": season,
                "date": d,
                "result_link": (r.get("result_link") or "").strip() or None,
                "place": int(r["place"]) if (r.get("place") or "").strip() else None,
                "round": (r.get("round") or "").strip() or None,
            }
            if season == "x":
                row["distance"] = distance
            for flag in _FLAGS:
                row[flag] = False
            rows.append(row)

    if reseasoned:
        print(f"  {reseasoned} result(s) moved to the right season (meet_seasons.csv)")
    if reassigned:
        print(f"  {reassigned} result(s) moved from a shared TFRRS id to their owner "
              f"(performance_owners.csv)")
    if dropped_unknown:
        print(
            f"  note: {dropped_unknown} cached performance rows from {len(dropped_ids)} "
            f"athlete(s) skipped — not in roster_raw.csv. Re-run roster.py (it keeps known "
            f"ids), or add their roster page to rosters.txt, to include them."
        )
    if dropped_window:
        print(
            f"  note: {dropped_window} mark(s) from {len(dropped_window_ids)} transferred "
            f"athlete(s) dropped — outside their Stevens window (results_from/through)."
        )
    return rows


_XC_KM = re.compile(r"^(\d+(?:\.\d+)?)(k|mile|m)$")
XC_PACE = (140, 600)  # seconds per km: faster than 2:20 or slower than 10:00 is a bad time


def xc_km(label: str | None) -> float | None:
    """'8k' -> 8.0, '4mile' -> 6.44, '3200m' -> 3.2; None when unreadable."""
    m = _XC_KM.match(label or "")
    if not m:
        return None
    n = float(m.group(1))
    return {"k": n, "mile": n * 1.609344, "m": n / 1000}[m.group(2)]


def split_xc(performances: list[dict],
             distances: dict[tuple[str, str], str] | None = None) -> tuple[list[dict], list[dict]]:
    """(track rows, cross country rows) from load_performances().

    `distances` (xc_distances.csv) corrects races TFRRS labels wrong.

    XC rows with an impossible time are dropped: TFRRS has phantom copies
    of some results (the 2013 Conn College Invitational lists each runner a
    second time with 0:00 or a few seconds, placed 200+), next to the real
    one. Anything faster than 2:20 or slower than 10:00 per km goes.
    """
    track = [p for p in performances if p["season"] != "x"]
    xc, bad, fixed = [], 0, 0
    for p in performances:
        if p["season"] != "x":
            continue
        m = _MEET_ID.search(p.get("result_link") or "")
        real = (distances or {}).get((m.group(1), p.get("distance"))) if m else None
        if real:
            p = {**p, "distance": real}
            fixed += 1
        km = xc_km(p.get("distance"))
        if km is None or not XC_PACE[0] <= float(p["mark"]) / km <= XC_PACE[1]:
            bad += 1
            continue
        xc.append(p)
    if fixed:
        print(f"  {fixed} XC result(s) given their real distance (xc_distances.csv)")
    if bad:
        print(f"  {bad} XC result(s) with an impossible time left out (TFRRS phantom rows)")
    return track, xc


def mark_xc_only(athletes: list[dict], track: list[dict], xc: list[dict]) -> list[dict]:
    """Flag the athletes who only run cross country, and drop the empty ones.

    An athlete only ever seen on an XC roster with no track results gets
    `xc_only: True`. If they have no XC results either they're one of the
    placeholder ids TFRRS made at re-registration (most of the 2018 batch)
    and are left out entirely. Everyone else is untouched.
    """
    with_track = {p["athlete_id"] for p in track}
    with_xc = {p["athlete_id"] for p in xc}
    out = []
    dropped = 0
    for a in athletes:
        a = dict(a)
        roster_only = a.pop("xc_roster_only", False)
        if roster_only and a["athlete_id"] not in with_track:
            if a["athlete_id"] not in with_xc:
                dropped += 1
                continue
            a["xc_only"] = True
        out.append(a)
    if dropped:
        print(f"  {dropped} XC roster id(s) with no results at all left out (placeholders)")
    return out


def xc_result_rows(xc: list[dict]) -> list[dict]:
    """Cross country rows as written to data/xc_results.json, with stable ids."""
    out = []
    for p in xc:
        m = _MEET_ID.search(p["result_link"] or "")
        out.append({
            "athlete_id": p["athlete_id"],
            "meet_id": int(m.group(1)) if m else None,
            "distance": p["distance"],
            "mark": float(p["mark"]),
            "date": p["date"],
            "place": p["place"],
        })
    out.sort(key=lambda r: (r["athlete_id"], r["date"], r["meet_id"] or 0, r["mark"]))
    for i, r in enumerate(out, start=1):
        r["result_id"] = i
    return [{"result_id": r.pop("result_id"), **r} for r in out]


def assign_ids(rows: list[dict]) -> None:
    """Deterministic ids so re-runs stay consistent."""
    rows.sort(key=lambda x: (x["athlete_id"], x["event_id"], x["date"], x["mark"]))
    for i, row in enumerate(rows, start=1):
        row["performance_id"] = i


def parse_list_mark(text: str) -> Decimal:
    """A top-10 list mark as stored: '4:22.01' -> 262.01 s, '13.43' -> 13.43,
    '3152 pts' -> 3152."""
    t = text.strip().removesuffix("pts").strip()
    if ":" in t:
        mins, secs = t.split(":")
        return (int(mins) * 60 + Decimal(secs)).quantize(_CENTS)
    return Decimal(t).quantize(_CENTS)


def load_list_marks(path: pathlib.Path) -> list[dict]:
    """Rows of list_marks.csv: top-10 list marks from meets that are not on
    TFRRS, added as performances so profiles agree with the list."""
    if not path.exists():
        return []
    rows = []
    with path.open(encoding="utf-8") as fh:
        lines = [ln for ln in fh if not ln.lstrip().startswith("#")]
    for r in csv.DictReader(lines):
        season = r["season"].strip()
        if season not in ("i", "o"):
            sys.exit(f"{path.name}: season must be i or o, got {season!r} ({r})")
        rows.append({
            "athlete_id": int(r["athlete_id"]),
            "event_id": int(r["event_id"]),
            "season": season,
            "mark_text": r["mark"].strip(),
            "mark": parse_list_mark(r["mark"]),
            "date": r["date"].strip(),
            "label": f'{r.get("athlete", "").strip()} {r.get("event", "").strip()}'.strip(),
        })
    return rows


def add_list_marks(
    performances: list[dict],
    list_marks: list[dict],
    known_athletes: set[int],
    aliases: dict[int, int],
    top10_path: pathlib.Path,
) -> int:
    """Append the list_marks.csv rows to the TFRRS performances (before ids and
    flags are assigned). Exits on a row that names an unknown athlete; warns when
    a row no longer matches the top-10 list or TFRRS now has the same mark."""
    on_list: set[tuple] = set()
    if top10_path.exists():
        for lst in json.loads(top10_path.read_text("utf-8")):
            if lst.get("relay"):
                continue
            s = "i" if lst["season"] == "indoor" else "o"
            for e in lst["entries"]:
                if e.get("athlete_id") is not None:
                    on_list.add((e["athlete_id"], lst["event_id"], s, e["mark"], e.get("date")))

    tfrrs_marks = {(p["athlete_id"], p["event_id"], p["season"], mark_key(p["mark"]))
                   for p in performances}
    seen = {(p["athlete_id"], p["event_id"], mark_key(p["mark"]), p["season"], p["date"])
            for p in performances}
    added = 0
    for lm in list_marks:
        aid = aliases.get(lm["athlete_id"], lm["athlete_id"])
        if known_athletes and aid not in known_athletes:
            sys.exit(f"list_marks.csv: athlete {lm['athlete_id']} ({lm['label']}) is not "
                     f"in the roster")
        if on_list and (aid, lm["event_id"], lm["season"], lm["mark_text"], lm["date"]) not in on_list:
            print(f"  WARNING: list_marks.csv row no longer matches the top-10 list: "
                  f"{lm['label']} {lm['mark_text']} {lm['date']}")
        if (aid, lm["event_id"], lm["season"], mark_key(lm["mark"])) in tfrrs_marks:
            print(f"  note: TFRRS now has {lm['label']} {lm['mark_text']}; its "
                  f"list_marks.csv row can be deleted")
            continue
        key = (aid, lm["event_id"], mark_key(lm["mark"]), lm["season"], lm["date"])
        if key in seen:
            continue
        seen.add(key)
        row = {
            "athlete_id": aid,
            "event_id": lm["event_id"],
            "mark": lm["mark"],
            "season": lm["season"],
            "date": lm["date"],
            "result_link": None,
            "place": None,
            "round": None,
            "source": "list",
        }
        for flag in _FLAGS:
            row[flag] = False
        performances.append(row)
        added += 1
    return added


# ---------------------------------------------------------------------------
# Flag the career-best rows in place.  Pure function of the performance list.
# ---------------------------------------------------------------------------
def default_season_start(today: date | None = None) -> str:
    """Sept 1 of the current academic year, as ISO (mirrors lib/season.ts)."""
    today = today or date.today()
    year = today.year if today.month >= 9 else today.year - 1
    return f"{year}-09-01"


def flag_bests(performances: list[dict], season_start: str) -> int:
    groups: dict[tuple[int, int], list[dict]] = defaultdict(list)
    for p in performances:
        groups[(p["athlete_id"], p["event_id"])].append(p)

    n_groups = 0
    for (athlete_id, event_id), rows in groups.items():
        higher_is_better = event_id in tfrrs.HIGHER_IS_BETTER_EVENTS
        best_of = (max if higher_is_better else min)

        def pick(subset: list[dict]) -> dict | None:
            return best_of(subset, key=lambda r: r["mark"]) if subset else None

        pb = pick(rows)
        if pb is None:
            continue
        n_groups += 1
        pb["is_personal_best"] = True
        pb["is_collegiate_best"] = True   # every TFRRS college mark counts
        for season in ("i", "o"):
            in_season = [r for r in rows if r["season"] == season]
            ob = pick(in_season)
            if ob:
                ob["is_overall_best"] = True
            sb = pick([r for r in in_season if r["date"] >= season_start])
            if sb:
                sb["is_season_best"] = True
    return n_groups


# ---------------------------------------------------------------------------
# CSV output
# ---------------------------------------------------------------------------
def _cell(value):
    if value is None:
        return ""
    if value is True:
        return 1
    if value is False:
        return 0
    return value


def _write(path: pathlib.Path, header: list[str], rows: list[dict]) -> None:
    with path.open("w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=header, extrasaction="ignore")
        w.writeheader()
        for row in rows:
            w.writerow({k: _cell(row.get(k)) for k in header})
    print(f"  wrote {len(rows):>5}  {path}")


def write_csvs(out_dir: pathlib.Path, athletes, events, performances) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    _write(out_dir / "athletes.csv",
           ["athlete_id", "first_name", "last_name", "year", "sex", "active"], athletes)
    _write(out_dir / "events.csv",
           ["event_id", "event_name", "event_season"],
           [{"event_id": e, "event_name": n, "event_season": s} for e, n, s in events])
    _write(out_dir / "performances.csv",
           ["performance_id", "athlete_id", "event_id", "mark", "season", "date",
            "result_link", "place", "round", *_FLAGS], performances)


# ---------------------------------------------------------------------------
# JSON output — what the static site imports at build time
# ---------------------------------------------------------------------------
def _dump_json(path: pathlib.Path, data) -> None:
    with path.open("w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    n = len(data) if isinstance(data, list) else 1
    print(f"  wrote {n:>5}  {path}")


def _merge_athletes(
    scraped: list[dict], existing_path: pathlib.Path, aliases: dict[int, int]
) -> list[dict]:
    """Combine the scraped roster with what's already in athletes.json, keeping
    the human-edited fields and demoting anyone no longer on the roster.

    `aliases` (alias id -> canonical id) has already been applied to `scraped`;
    here it only steers the manual-field carry-over: a canonical inherits any
    nickname/bio/status/... set on one of its alias entries, and alias ids get
    no output row of their own.
    """
    prior: dict[int, dict] = {}
    if existing_path.exists():
        try:
            prior = {a["athlete_id"]: a for a in json.loads(existing_path.read_text("utf-8"))}
        except (json.JSONDecodeError, KeyError, TypeError):
            print(f"  note: could not parse existing {existing_path.name}; starting fresh")

    canon_sources: dict[int, list[int]] = defaultdict(list)
    for alias, canon in aliases.items():
        canon_sources[canon].append(alias)

    def manual_for(canon_id: int) -> dict:
        """Merge manual fields from the canonical's prior row + its aliases'."""
        base = dict(_MANUAL_ATHLETE_DEFAULTS)
        for src in (canon_id, *canon_sources.get(canon_id, [])):
            for k, v in prior.get(src, {}).items():
                if k in base and base[k] in (None, [], "") and v not in (None, [], ""):
                    base[k] = v
        return base

    scraped_by_id = {a["athlete_id"]: a for a in scraped}
    out: list[dict] = []

    for athlete_id, a in scraped_by_id.items():
        base = manual_for(athlete_id)
        base["athlete_id"] = athlete_id
        for field in _SCRAPED_ATHLETE_FIELDS:
            base[field] = a[field]
        if a.get("xc_only"):
            base["xc_only"] = True
        if base.get("year_override") is not None:
            base["year"] = base["year_override"]
        if base.get("active_override") is not None:
            base["active"] = bool(base["active_override"])
        out.append(base)

    # Keep athletes who have dropped off the roster, flagged inactive — but not
    # alias ids (they've been folded into their canonical above).
    for athlete_id, a in prior.items():
        if athlete_id in scraped_by_id or athlete_id in aliases:
            continue
        a = dict(a)
        for field, default in _MANUAL_ATHLETE_DEFAULTS.items():
            a.setdefault(field, default)
        a["active"] = bool(a["active_override"]) if a["active_override"] is not None else False
        out.append(a)

    out.sort(key=lambda r: (str(r.get("last_name", "")).lower(),
                            str(r.get("first_name", "")).lower()))
    return out


def write_site_json(site_dir: pathlib.Path, athletes, events, performances, aliases,
                    xc_results: list[dict] | None = None) -> None:
    site_dir.mkdir(parents=True, exist_ok=True)

    merged = _merge_athletes(athletes, site_dir / "athletes.json", aliases)
    _dump_json(site_dir / "athletes.json", merged)

    _dump_json(site_dir / "events.json", [
        {
            "event_id": e,
            "event_name": n,
            "event_season": s,
            "higher_is_better": e in tfrrs.HIGHER_IS_BETTER_EVENTS,
        }
        for e, n, s in events
    ])

    _dump_json(site_dir / "performances.json", [
        {
            "performance_id": p["performance_id"],
            "athlete_id": p["athlete_id"],
            "event_id": p["event_id"],
            "mark": float(p["mark"]),
            "season": p["season"],
            "date": p["date"],
            "result_link": p["result_link"],
            "place": p["place"],
            "round": p["round"],
            **{flag: bool(p[flag]) for flag in _FLAGS},
            **({"source": p["source"]} if p.get("source") else {}),
        }
        for p in performances
    ])

    if xc_results is not None:
        _dump_json(site_dir / "xc_results.json", xc_results)

    # Human-maintained files: only create them if they don't exist yet.
    for name in ("qualifying_standards.json", "blog_posts.json"):
        path = site_dir / name
        if not path.exists():
            _dump_json(path, [])


# ---------------------------------------------------------------------------
# Optional: push straight into the site's SQL Server database
# ---------------------------------------------------------------------------
def _sqlserver_conn_str() -> str:
    url = os.environ.get("STEVENS_DATABASE_URL", "").strip()
    driver = os.environ.get("STEVENS_DB_DRIVER", "ODBC Driver 17 for SQL Server")
    if url.startswith("sqlserver://"):
        body = url[len("sqlserver://"):]
        head, *kvs = body.split(";")
        params = {k.strip().lower(): v.strip()
                  for k, v in (kv.split("=", 1) for kv in kvs if "=" in kv)}
        server = head.replace(":", ",")  # host:port -> host,port for ODBC
        parts = [f"DRIVER={{{driver}}}", f"SERVER={server}",
                 f"DATABASE={params.get('database', '')}"]
        if params.get("user"):
            parts += [f"UID={params['user']}", f"PWD={params.get('password', '')}"]
        if params.get("integratedsecurity", "").lower() == "true" or not params.get("user"):
            parts.append("Trusted_Connection=yes")
        parts.append("Encrypt=yes" if params.get("encrypt", "").lower() == "true" else "Encrypt=no")
        parts.append("TrustServerCertificate=yes"
                     if params.get("trustservercertificate", "").lower() == "true"
                     else "TrustServerCertificate=no")
        return ";".join(parts) + ";"

    # Fall back to discrete env vars (local dev default matches the old tools).
    server = os.environ.get("STEVENS_DB_SERVER", r"MICKLAPTOP\TEW_SQLEXPRESS")
    database = os.environ.get("STEVENS_DB_NAME", "stevens_stats")
    user = os.environ.get("STEVENS_DB_USER", "")
    parts = [f"DRIVER={{{driver}}}", f"SERVER={server}", f"DATABASE={database}"]
    if user:
        parts += [f"UID={user}", f"PWD={os.environ.get('STEVENS_DB_PASSWORD', '')}",
                  "Encrypt=yes", "TrustServerCertificate=yes"]
    else:
        parts.append("Trusted_Connection=yes")
    return ";".join(parts) + ";"


def push_to_sqlserver(athletes, events, performances) -> None:
    try:
        import pyodbc
    except ModuleNotFoundError:
        sys.exit("--push needs pyodbc:  pip install pyodbc")

    conn = pyodbc.connect(_sqlserver_conn_str(), autocommit=False)
    cur = conn.cursor()
    cur.fast_executemany = True
    print("  connected")

    # Events (static reference data) --------------------------------------------
    cur.executemany(
        """MERGE Events AS t
           USING (SELECT ? AS event_id, ? AS event_name, ? AS event_season) AS s
           ON t.event_id = s.event_id
           WHEN MATCHED THEN UPDATE SET event_name = s.event_name, event_season = s.event_season
           WHEN NOT MATCHED THEN INSERT (event_id, event_name, event_season)
                VALUES (s.event_id, s.event_name, s.event_season);""",
        [(e, n, s) for e, n, s in events],
    )
    print(f"  events merged ({len(events)})")

    # Athletes (leave nickname/bio/image_path/graduation_year alone) -----------
    cur.executemany(
        """MERGE Athletes AS t
           USING (SELECT ? AS athlete_id, ? AS first_name, ? AS last_name,
                         ? AS year, ? AS sex) AS s
           ON t.athlete_id = s.athlete_id
           WHEN MATCHED THEN UPDATE SET first_name = s.first_name,
                                        last_name  = s.last_name,
                                        year       = s.year,
                                        sex        = s.sex,
                                        active     = 1
           WHEN NOT MATCHED THEN INSERT (athlete_id, first_name, last_name, year, sex, active)
                VALUES (s.athlete_id, s.first_name, s.last_name, s.year, s.sex, 1);""",
        [(a["athlete_id"], a["first_name"], a["last_name"], a["year"], a["sex"]) for a in athletes],
    )
    roster_ids = [a["athlete_id"] for a in athletes]
    if roster_ids:
        placeholders = ",".join("?" * len(roster_ids))
        cur.execute(
            f"UPDATE Athletes SET active = 0 WHERE athlete_id NOT IN ({placeholders})",
            roster_ids,
        )
    print(f"  athletes merged ({len(athletes)}); off-roster athletes marked inactive")

    # Performances: MERGE on the natural key, refreshing flags ----------------
    cur.executemany(
        """MERGE Performances AS t
           USING (SELECT ? AS athlete_id, ? AS event_id, ? AS mark, ? AS season,
                         ? AS date, ? AS result_link, ? AS ranking,
                         ? AS is_personal_best, ? AS is_collegiate_best,
                         ? AS is_overall_best, ? AS is_season_best) AS s
           ON  t.athlete_id = s.athlete_id AND t.event_id = s.event_id
           AND t.mark = s.mark AND t.season = s.season AND t.date = s.date
           WHEN MATCHED THEN UPDATE SET
               result_link        = s.result_link,
               is_personal_best   = s.is_personal_best,
               is_collegiate_best = s.is_collegiate_best,
               is_overall_best    = s.is_overall_best,
               is_season_best     = s.is_season_best
           WHEN NOT MATCHED THEN INSERT
               (athlete_id, event_id, mark, season, date, result_link, ranking,
                is_personal_best, is_collegiate_best, is_overall_best, is_season_best)
               VALUES (s.athlete_id, s.event_id, s.mark, s.season, s.date, s.result_link,
                       s.ranking, s.is_personal_best, s.is_collegiate_best,
                       s.is_overall_best, s.is_season_best);""",
        [(p["athlete_id"], p["event_id"], p["mark"], p["season"], p["date"],
          p["result_link"], p["place"],
          int(p["is_personal_best"]), int(p["is_collegiate_best"]),
          int(p["is_overall_best"]), int(p["is_season_best"])) for p in performances],
    )
    print(f"  performances merged ({len(performances)})")

    conn.commit()
    conn.close()
    print("  committed")


# ---------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data-dir", type=pathlib.Path, default=DATA_DIR,
                    help="scratch dir for the raw + CSV files (default: scraper/data)")
    ap.add_argument("--site-dir", type=pathlib.Path, default=SITE_DATA_DIR,
                    help="where the site's JSON is written (default: stevens_stats/data)")
    ap.add_argument("--since", default=None,
                    help="season-best cutoff date YYYY-MM-DD (default: Sep 1 of the current academic year)")
    ap.add_argument("--no-site-json", action="store_true", help="skip writing the site JSON")
    ap.add_argument("--aliases", type=pathlib.Path, default=ALIASES_CSV,
                    help="duplicate-athlete map (default: scraper/athlete_aliases.csv)")
    ap.add_argument("--push", action="store_true", help="also write to the SQL Server database")
    args = ap.parse_args(argv)

    season_start = args.since or default_season_start()
    print(f"season-best cutoff: {season_start}")

    aliases = load_aliases(args.aliases)
    if aliases:
        print(f"athlete aliases: {len(aliases)} id(s) folded into {len(set(aliases.values()))} canonical")

    windows = load_result_windows(args.site_dir / "athletes.json", aliases)
    if windows:
        print(f"result windows: {len(windows)} transferred athlete(s) clipped to their Stevens span")

    owners = load_owners(OWNERS_CSV)
    if owners:
        print(f"result owners: {len(owners)} result(s) on shared TFRRS ids pinned to their owner")

    athletes = load_athletes(args.data_dir / "roster_raw.csv", aliases)
    known = {a["athlete_id"] for a in athletes}
    performances, xc = split_xc(load_performances(
        args.data_dir / "performances_raw.csv", known, aliases, windows, owners,
        load_meet_seasons(MEET_SEASONS_CSV),
    ), load_xc_distances(XC_DISTANCES_CSV))
    athletes = mark_xc_only(athletes, performances, xc)
    xc_results = xc_result_rows(xc)
    n_list = add_list_marks(performances, load_list_marks(LIST_MARKS_CSV), known, aliases,
                            args.site_dir / "top10.json")
    if n_list:
        print(f"list marks: {n_list} top-10 mark(s) not on TFRRS added (list_marks.csv)")
    assign_ids(performances)
    n_groups = flag_bests(performances, season_start)
    events = tfrrs.EVENT_ROWS

    print(f"athletes={len(athletes)}  events={len(events)}  "
          f"performances={len(performances)}  athlete-event groups={n_groups}  "
          f"xc results={len(xc_results)} ({sum(1 for a in athletes if a.get('xc_only'))} XC-only athletes)")

    write_csvs(args.data_dir, athletes, events, performances)

    if not args.no_site_json:
        write_site_json(args.site_dir, athletes, events, performances, aliases, xc_results)

    if args.push:
        print("pushing to SQL Server ...")
        push_to_sqlserver(athletes, events, performances)

    print("done")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
