"""Find Stevens athletes from before TFRRS's team rosters begin (fall 2009).

    python backfill_old.py --before 2010-09-01      # one round
    python history.py --ids $(cat data/backfill_new_ids.txt)
    ... repeat until a round finds nobody new, then load.py

TFRRS's oldest Stevens team-roster page is 2009-10 (config_hnd=3 in
rosters.txt), so anyone whose career ended before then is on no roster page
and roster.py never finds them. Their results are on TFRRS all the same, and
every event results page lists each Stevens athlete in it with a link to
their profile. So: read the event pages we already have links to (from
teammates' histories), collect the Stevens athletes we don't know yet, add
them to roster_raw.csv as alumni, and let history.py scrape them. Their
histories link more old meets, which may hold more unknown teammates —
hence rounds.

Reads    data/performances_raw.csv   (result links: which event pages to read)
         data/roster_raw.csv         (who is known already)
         athlete_aliases.csv         (duplicate ids count as known)
Writes   data/roster_raw.csv         (+ new athletes, active=0)
         data/backfill_new_ids.txt   (this round's new ids, for history.py)
         data/backfill_visited.json  (event pages already read; makes rounds cheap)
"""

from __future__ import annotations

import argparse
import csv
import json
import pathlib
import re
import sys

import tfrrs

HERE = pathlib.Path(__file__).resolve().parent
DATA_DIR = HERE / "data"
ROSTER = DATA_DIR / "roster_raw.csv"
PERF_CACHE = DATA_DIR / "performances_raw.csv"
VISITED = DATA_DIR / "backfill_visited.json"
NEW_IDS = DATA_DIR / "backfill_new_ids.txt"
ALIASES = HERE / "athlete_aliases.csv"

_ATHLETE = re.compile(r"/athletes/(\d+)")
# Exactly our team pages. A looser "_Stevens" match also hits Thaddeus Stevens
# (PA_jcollege_m_Thaddeus_Stevens), a PA junior college at the same meets.
_STEVENS_TEAM = re.compile(r"/teams/(?:tf|xc)/NJ_college_[mf]_Stevens\.html", re.I)
_ANY_TEAM = re.compile(r"/teams/(?:tf|xc)/[^\"'/]+\.html", re.I)
_CLASS = re.compile(r"\b(FR|SO|JR|SR|GR)(?:-\d)?\b")


def _known_ids() -> set[int]:
    ids: set[int] = set()
    with ROSTER.open(encoding="utf-8") as fh:
        ids |= {int(r["athlete_id"]) for r in csv.DictReader(fh) if r.get("athlete_id")}
    if ALIASES.exists():
        for ln in ALIASES.read_text("utf-8").splitlines():
            parts = [p.strip() for p in ln.split("#", 1)[0].split(",")]
            ids |= {int(p) for p in parts[:2] if p.isdigit()}
    return ids


def _event_pages(before: str) -> dict[str, int]:
    """event-page url -> one athlete id we know is on it (for the parser self-check)."""
    pages: dict[str, int] = {}
    with PERF_CACHE.open(encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            link = (r.get("result_link") or "").strip()
            if link and r.get("date", "") < before and "/results/" in link:
                pages.setdefault(link, int(r["athlete_id"]))
    return pages


def _split_name(raw: str) -> tuple[str, str]:
    raw = " ".join(raw.split())
    if "," in raw:  # "Currie, Trevor"
        last, first = (s.strip() for s in raw.split(",", 1))
    else:  # "Trevor Currie"
        first, _, last = raw.rpartition(" ")
    return first.title() if first.isupper() else first, last.title() if last.isupper() else last


def _own_cells(tr):
    """The row's own cells. Old pages leave <tr>s unclosed, so html.parser nests
    every later row inside the first one: a whole heat would read as one row
    (with one Stevens link in it). Only the row's direct <td>s are its own."""
    return tr.find_all(["td", "th"], recursive=False)


def parse_stevens_athletes(soup) -> dict[int, tuple[str, str, str | None]]:
    """{athlete_id: (first, last, class_year)} for every row with a Stevens team link."""
    out: dict[int, tuple[str, str, str | None]] = {}
    for tr in soup.find_all("tr"):
        cells = _own_cells(tr)
        if not any(_STEVENS_TEAM.search(str(td)) for td in cells):
            continue
        cls = _CLASS.search(" ".join(td.get_text(" ", strip=True) for td in cells))
        for a in (a for td in cells for a in td.find_all("a", href=True)):
            m = _ATHLETE.search(a["href"])
            if m and a.get_text(strip=True):
                first, last = _split_name(a.get_text(" ", strip=True))
                out.setdefault(int(m.group(1)), (first, last, cls.group(0) if cls else None))
    return out


def is_stevens_profile(athlete_id: int) -> bool | None:
    """Second guard: False if the athlete's own TFRRS page names another team.
    Pre-2009 profiles often name no team at all; those pass on the strength of
    the event-page row. None = the page didn't load."""
    soup = tfrrs.fetch(f"{tfrrs.TFRRS_BASE}/athletes/{athlete_id}")
    if soup is None:
        return None
    teams = [a["href"] for a in soup.find_all("a", href=True) if _ANY_TEAM.search(a["href"])]
    return not teams or any(_STEVENS_TEAM.search(t) for t in teams)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--before", default="2010-09-01",
                    help="only read event pages for marks before this date")
    ap.add_argument("--limit", type=int, help="read at most N event pages (smoke test)")
    args = ap.parse_args(argv)

    known = _known_ids()
    visited: set[str] = set(json.loads(VISITED.read_text("utf-8"))) if VISITED.exists() else set()
    pages = {u: a for u, a in _event_pages(args.before).items() if u not in visited}
    todo = sorted(pages)[: args.limit] if args.limit else sorted(pages)
    print(f"{len(known)} known athletes; {len(todo)} event pages to read "
          f"({len(visited)} read in earlier rounds)")

    found: dict[int, tuple[str, str, str, str | None]] = {}  # id -> first, last, sex, class
    checked = misses = 0
    for n, url in enumerate(todo, 1):
        soup = tfrrs.fetch(url)
        visited.add(url)  # a page that fails to load isn't retried this run
        if soup is None:
            continue
        rows = parse_stevens_athletes(soup)
        # self-check: the teammate whose history linked this page must be on it
        checked += 1
        if pages[url] not in rows:
            misses += 1
            if misses <= 2:
                snippet = re.sub(r"\s+", " ", str(soup.find("table") or soup)[:1500])
                print(f"    ! parser didn't find {pages[url]} on {url}\n      {snippet}")
        sex = "F" if "/Womens-" in url or "_f_" in url else "M"
        for aid, (first, last, cls) in rows.items():
            if aid not in known and aid not in found:
                found[aid] = (first, last, sex, cls)
                print(f"  ({n}/{len(todo)}) NEW {aid} {first} {last} [{sex}] {cls or ''}  <- {url}")
        if checked == 10 and misses == 10:
            sys.exit("parser found none of the known athletes on 10 pages — HTML changed? aborting")

    # Confirm each candidate on their own profile; the check must pass for a
    # known teammate first, or the profile HTML has changed and we stop.
    probe = next(iter(pages.values()), None)
    if found and probe is not None and not is_stevens_profile(probe):
        sys.exit(f"profile check failed for known teammate {probe} — HTML changed? aborting")
    for aid in sorted(found):
        ok = is_stevens_profile(aid)
        if not ok:
            first, last, *_ = found.pop(aid)
            print(f"  rejected {aid} {first} {last}: profile "
                  f"{'not found' if ok is None else 'names another team'}")

    VISITED.write_text(json.dumps(sorted(visited)), encoding="utf-8")
    NEW_IDS.write_text(" ".join(str(i) for i in sorted(found)), encoding="utf-8")
    if found:
        with ROSTER.open("a", newline="", encoding="utf-8") as fh:
            w = csv.writer(fh)
            for aid, (first, last, sex, cls) in sorted(found.items()):
                w.writerow([aid, first, last, cls or "", sex, 0])
    print(f"\nself-check: known teammate found on {checked - misses}/{checked} pages")
    print(f"{len(found)} new athlete(s) confirmed and added to {ROSTER.name} as alumni")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
