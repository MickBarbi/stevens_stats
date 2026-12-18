"""Stevens relay results, read from TFRRS meet pages.

    python relays.py                 # fetch only meets not in the file yet
    python relays.py --limit 5       # first 5 to fetch (smoke test)
    python relays.py --meet 95929    # re-fetch one meet (after a TFRRS fix)
    python relays.py --workers 4     # backfill: several meets at a time
    python relays.py --all-seasons   # also every past season's team page

Athlete pages on TFRRS (what history.py reads) don't list relays, so they
come from the meets instead: for every meet Stevens has a result at, open the
meet's page, follow each relay event, and keep the Stevens rows.

The meets are the ones in performances.json plus the ones on the Stevens team
pages (this season's, or every season with --all-seasons): a meet where
Stevens ran only relays (the Penn Relays) has no individual result, so only
the team page knows about it. Such a meet's date and season come from its
page header (indoor if it names a banked / flat track or falls Nov-Feb;
meet_seasons.csv overrides).

Reads   ../data/performances.json   (the meet ids, dates and seasons)
        the TFRRS team pages         (relay-only meets)
        athlete_aliases.csv          (old TFRRS ids -> the profile they merge into)
        meet_seasons.csv             (season fixes, for relay-only meets)
Writes  ../data/relays.json         {meet_id: {"meet", "date", "season", "relays": [...]}}

Each relay: event ("4x400 Relay"), gender ("m" | "f"), team ("A", "B" or
null when Stevens ran one team), mark (seconds), place (or null), round
("Prelims", "Finals", ... or null) and legs [{name, athlete_id}] in running
order (athlete_id is the TFRRS id, aliases applied; null when unlinked).

`relays.json` is committed and is a cache, like meet_tracks.json: a meet is
fetched once, the first time it shows up (a meet with no Stevens relays is
stored with an empty list, so it isn't fetched again). A meet whose own page
fails to load is left out, so the next run tries it again; one whose relay
pages fail is kept with what loaded, its failed pages listed under "failed",
and fetched again on the next runs, three tries in all (TFRRS has a few old
pages that always error). Hand edits stick.

TFRRS prints several decoy TIME cells per row and hides all but one with a
<style> rule (`.round_... { display: none }`); the mark is the one cell whose
class isn't hidden.
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor

import tfrrs
from load import ALIASES_CSV, MEET_SEASONS_CSV, load_aliases, load_meet_seasons

SITE_DIR = pathlib.Path(__file__).resolve().parent.parent / "data"
PERFORMANCES = SITE_DIR / "performances.json"
OUT = SITE_DIR / "relays.json"

_MEET_LINK = re.compile(r"/results/(\d+)/\d+/([^/]+)/")
_HIDDEN = re.compile(r"\.([\w-]+)\s*\{\s*display\s*:\s*none")
_TEAM = re.compile(
    r"^Stevens(?:\s+(?:Institute(?:\s+of\s+Technology)?|Tech))?"
    r"\s*(?:['\"‘’“”(]?\s*([A-Z])\s*['\"‘’“”)]?)?$"
)
_ATHLETE_ID = re.compile(r"/athletes/(\d+)")


def known_meets(perf_path: pathlib.Path) -> dict[str, dict]:
    """meet_id -> {meet, date (first day), season}, from the scraped results."""
    out: dict[str, dict] = {}
    seasons: dict[str, dict[str, int]] = {}
    for p in json.loads(perf_path.read_text("utf-8")):
        m = _MEET_LINK.search(p.get("result_link") or "")
        if not m:
            continue
        mid = m.group(1)
        cur = out.setdefault(
            mid, {"meet": re.sub(r"_+", " ", m.group(2)).strip(), "date": p["date"], "season": None}
        )
        cur["date"] = min(cur["date"], p["date"])
        s = seasons.setdefault(mid, {})
        s[p["season"]] = s.get(p["season"], 0) + 1
    for mid, s in seasons.items():
        out[mid]["season"] = max(s, key=s.get)
    return out


# a meet link (/results/<id>/<Meet_Name>) or a mark's (/results/<id>/<n>/<Meet_Name>/<Event>)
_TEAM_MEET = re.compile(r"/results/(\d+)/(?:\d+/)?([^/?#]+)")
_HEADER_DATE = re.compile(r"[A-Z][a-z]+\s+\d{1,2}(?:\s*-\s*(?:[A-Z][a-z]+\s+)?\d{1,2})?,\s*\d{4}")


def team_meets(all_seasons: bool) -> dict[str, str]:
    """meet_id -> name for the track meets on the Stevens team pages (men and
    women): this season's, or every season's. A past season's page lists the
    current meets, not its own, but its season-best marks (relays included)
    link to their meets, which is how an old relay-only meet is found."""
    out: dict[str, str] = {}
    for url in tfrrs.TEAM_PAGES.values():
        soup = tfrrs.fetch(url)
        if soup is None:
            continue
        pages = [soup]
        sel = soup.find("select", attrs={"name": "config_hnd"})
        if all_seasons and sel:
            for opt in sel.find_all("option")[1:]:
                page = tfrrs.fetch(f"{url}?config_hnd={opt.get('value')}")
                if page is not None:
                    pages.append(page)
        for page in pages:
            for a in page.find_all("a", href=True):
                m = _TEAM_MEET.search(a["href"])
                if m and "/xc/" not in a["href"]:
                    out.setdefault(m.group(1), re.sub(r"_+", " ", m.group(2)).strip())
    return out


def meet_header(soup, season_fix: str | None) -> tuple[str | None, str | None]:
    """(date, season) from a meet page's header, for a meet with no
    individual results to take them from."""
    cells = [c.get_text(" ", strip=True) for c in soup.select(".panel-heading-normal-text")]
    date = next((tfrrs.parse_meet_date(m.group(0)) for c in cells
                 if (m := _HEADER_DATE.search(c))), None)
    if season_fix:
        return date, season_fix
    if date is None:
        return None, None
    indoor = any(re.search(r"\((Banked|Flat)\)", c, re.I) for c in cells) or \
        int(date[5:7]) in (11, 12, 1, 2)
    return date, "i" if indoor else "o"


def event_name(text: str) -> str | None:
    """'4 x 400 Relay' -> '4x400 Relay'; 'DMR' -> 'Distance Medley Relay'."""
    t = re.sub(r"\s+", " ", text).strip()
    t = re.sub(r"^(Men'?s|Women'?s)\s+", "", t, flags=re.I)
    if re.search(r"distance medley|\bDMR\b", t, re.I):
        return "Distance Medley Relay"
    if re.search(r"sprint medley|\bSMR\b", t, re.I):
        return "Sprint Medley Relay"
    if re.search(r"\d\s*x\s*1\s*mile", t, re.I):
        return "4xMile Relay"
    m = re.search(r"(\d)\s*x\s*(\d+)\s*(?:m(?:eters?)?)?\s*(hurdles?|shuttle)?", t, re.I)
    if m and re.search(r"relay|shuttle", t, re.I):
        name = f"{m.group(1)}x{m.group(2)}"
        return f"{name} Shuttle Hurdle Relay" if m.group(3) else f"{name} Relay"
    return None


def relay_events(soup) -> list[tuple[str, str, str]]:
    """(url, gender, event) for each relay event on a meet's page."""
    out, seen = [], set()
    for a in soup.find_all("a", href=True):
        href = a["href"]
        if not _MEET_LINK.search(href) or href in seen:
            continue
        slug = href.rstrip("/").rsplit("/", 1)[-1]
        g = "f" if slug.startswith("Womens-") else "m" if slug.startswith("Mens-") else None
        ev = event_name(a.get_text(" ", strip=True)) or event_name(slug.replace("-", " "))
        if g and ev:
            seen.add(href)
            out.append((href, g, ev))
    return out


def _hidden_classes(soup) -> set[str]:
    hidden: set[str] = set()
    for st in soup.find_all("style"):
        hidden.update(_HIDDEN.findall(st.get_text()))
    return hidden


def _mark(tds, time_cols: list[int], hidden: set[str]) -> float | None:
    """The one TIME cell that isn't a hidden decoy."""
    for i in time_cols:
        if i >= len(tds) or any(c in hidden for c in tds[i].get("class") or []):
            continue
        v = tfrrs.parse_mark(tds[i].get_text(" ", strip=True))
        if v is not None:
            return float(v)
    return None


_ROUNDS = (("prelim", "Prelims"), ("semi", "Semis"), ("final", "Finals"))


def _is_heading(tag) -> bool:
    return tag.name in ("h3", "h4", "h5", "div") and any(
        "title" in c or "heading" in c for c in tag.get("class") or []
    )


def parse_relays(soup, gender: str, event: str, aliases: dict[int, int]) -> list[dict]:
    out = []
    hidden = _hidden_classes(soup)
    tables = [
        t for t in soup.find_all("table")
        if {"TEAM", "ATHLETES"} <= {th.get_text(" ", strip=True).upper() for th in t.find_all("th")}
    ]
    # Each round has a full-width summary table, then one half-width table per
    # heat repeating the same rows (last names only): read the summaries.
    full = [t for t in tables if "col-lg-12" in (t.parent.get("class") or [])]
    for table in full or tables:
        heads = [th.get_text(" ", strip=True).upper() for th in table.find_all("th")]
        title = table.find_previous(_is_heading)
        rnd = re.sub(r"\s+", " ", title.get_text(" ", strip=True)) if title else ""
        rnd = next((label for key, label in _ROUNDS if key in rnd.lower()), None)
        ti, ai = heads.index("TEAM"), heads.index("ATHLETES")
        si = heads.index("SQUAD") if "SQUAD" in heads else None  # older pages: A / B / C
        time_cols = [i for i, h in enumerate(heads) if h in ("TIME", "MARK")]
        for tr in table.find_all("tr"):
            tds = tr.find_all("td")
            if len(tds) <= max(ti, ai):
                continue
            team = re.sub(r"\s+", " ", tds[ti].get_text(" ", strip=True))
            m = _TEAM.match(team)
            if not m:
                continue
            legs = []
            for a in tds[ai].find_all("a", href=True):
                idm = _ATHLETE_ID.search(a["href"])
                if not idm:
                    continue
                tid = int(idm.group(1))
                legs.append({
                    "name": re.sub(r"\s+", " ", a.get_text(" ", strip=True)),
                    "athlete_id": aliases.get(tid, tid),
                })
            if not legs:  # names without links
                legs = [{"name": n.strip(), "athlete_id": None}
                        for n in tds[ai].get_text(" ", strip=True).split(",") if n.strip()]
            mark = _mark(tds, time_cols, hidden)
            if mark is None:
                continue  # DNF / DQ / DNS
            place = tds[0].get_text(strip=True)
            out.append({
                "event": event,
                "gender": gender,
                "team": m.group(1) or (
                    (tds[si].get_text(strip=True) or None) if si is not None else None
                ),
                "mark": mark,
                "place": int(place) if place.isdigit() and int(place) > 0 else None,
                "round": rnd,
                "legs": legs,
            })
    return out


def fetch_meet(
    mid: str, aliases: dict[int, int], season_fix: str | None = None
) -> tuple[list[dict], list[str], tuple[str | None, str | None]] | None:
    """(Stevens relays, relay pages that failed to load, (date, season) from
    the header), or None when the meet's own page didn't load."""
    soup = tfrrs.fetch(f"{tfrrs.TFRRS_BASE}/results/{mid}")
    if soup is None:
        return None
    header = meet_header(soup, season_fix)
    relays, failed = [], []
    for url, gender, event in relay_events(soup):
        page = tfrrs.fetch(url)
        if page is None:
            failed.append(url)
            continue
        found = parse_relays(page, gender, event, aliases)
        for r in found:
            r["link"] = url
        relays += found
    return relays, failed, header


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--limit", type=int, help="fetch at most N meets")
    ap.add_argument("--meet", action="append", default=[], help="re-fetch this meet id")
    ap.add_argument("--all-seasons", action="store_true",
                    help="read every season's team page for relay-only meets (backfill)")
    ap.add_argument("--workers", type=int, default=1,
                    help="meets fetched at once (1 for the weekly run; a few for a backfill)")
    args = ap.parse_args(argv)

    meets = known_meets(PERFORMANCES)
    aliases = load_aliases(ALIASES_CSV)
    season_fixes = load_meet_seasons(MEET_SEASONS_CSV)
    # relay-only meets: on the team pages, with no individual results
    relay_only = {
        mid: name for mid, name in team_meets(args.all_seasons).items() if mid not in meets
    }
    for mid, name in relay_only.items():
        meets[mid] = {"meet": name, "date": None, "season": None, "relay_only": True}
    known: dict[str, dict] = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {}

    # a meet with a relay page that failed to load is tried again, up to 3 times
    todo = [
        mid for mid in sorted(meets, key=int)
        if mid not in known or mid in args.meet
        or (known[mid].get("failed") and known[mid].get("tries", 1) < 3)
    ]
    if args.limit:
        todo = todo[: args.limit]
    print(f"{len(meets)} meets, {len(known)} already checked, {len(todo)} to fetch")

    def save() -> None:
        OUT.write_text(
            json.dumps({k: known[k] for k in sorted(known, key=int)}, indent=1, ensure_ascii=False)
            + "\n",
            encoding="utf-8",
        )

    failed = 0
    done = 0
    lock = threading.Lock()

    def one(mid: str) -> None:
        nonlocal failed, done
        got = fetch_meet(mid, aliases, season_fixes.get(mid))
        with lock:
            done += 1
            print(f"({done}/{len(todo)}) {mid}  {meets[mid]['meet']}")
            if got is None:
                failed += 1
                return
            relays, bad, (date, season) = got
            entry = {**meets[mid], "relays": relays}
            if entry.pop("relay_only", False):
                if date is None:
                    print(f"    ! no date in the meet header; skipped")
                    failed += 1
                    return
                entry.update(date=date, season=season, relay_only=True)
            if bad:  # keep what loaded; note what didn't, to retry
                entry["failed"] = bad
                entry["tries"] = known.get(mid, {}).get("tries", 0) + 1
                print(f"    {len(bad)} relay page(s) failed to load (try {entry['tries']} of 3)")
            known[mid] = entry
            for r in relays:
                print(f"    {r['gender']} {r['event']}{' ' + r['team'] if r['team'] else ''}"
                      f" {r['mark']} pl {r['place']} ({len(r['legs'])} legs)")
            if done % 10 == 0:
                save()  # a long backfill keeps its progress

    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        list(pool.map(one, todo))
    # meet details can change (season fix, a dropped meet): keep them current
    for mid in known:
        if mid in meets and not meets[mid].get("relay_only"):
            known[mid].update({k: meets[mid][k] for k in ("meet", "date", "season")})
            known[mid].pop("relay_only", None)  # it has individual results now
    save()
    total = sum(len(v["relays"]) for v in known.values())
    print(f"\nwrote {len(known)} meets, {total} Stevens relays -> {OUT}"
          + (f"; {failed} failed (will retry)" if failed else ""))
    return 1 if failed and failed == len(todo) else 0


if __name__ == "__main__":
    sys.exit(main())
