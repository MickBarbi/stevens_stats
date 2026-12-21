"""Fetch the track & field schedule from stevensducks.com -> data/schedule.json,
and the cross country schedule -> data/xc_schedule.json.

    python scraper/schedule.py              # fetch and write
    python scraper/schedule.py --check      # fetch and print, write nothing

Reads the men's and women's schedule pages (Sidearm, the same site as the
rosters), merges them into one list of meets, and joins the days of a
multi-day meet into one entry. Each meet has its dates, location, start time
(when listed), which teams go, and the athletics department's links: the
meet's own page and, once it's done, the "Recap" stories (one per team and
day, each with its team and date).

The site uses this for the home page's next-meet card, the schedule on the
Meets page and the /schedule.ics calendar feed. The "Update data" Action
runs it every refresh, and "Update schedule" runs it on Thursdays.

Never blocks a refresh: if the site is down, its layout changes or a page
parses as empty, this keeps the current data/schedule.json, prints a
warning (an annotation in Actions) and exits 0. Track and cross country are
fetched and kept independently: one failing doesn't stop the other.

The XC pages title their season with one year ("2026"); it's read as the
academic year it starts ("2026-27"), the same as track's. The site doesn't
use xc_schedule.json yet (docs/XC_PLAN.md, Phase 3).
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import pathlib
import re
import sys

import requests
from bs4 import BeautifulSoup

from tfrrs import USER_AGENT

ORIGIN = "https://stevensducks.com"
PAGES = {
    "m": f"{ORIGIN}/sports/mens-track-and-field/schedule",
    "f": f"{ORIGIN}/sports/womens-track-and-field/schedule",
}
XC_PAGES = {
    "m": f"{ORIGIN}/sports/mens-cross-country/schedule",
    "f": f"{ORIGIN}/sports/womens-cross-country/schedule",
}
OUT = pathlib.Path(__file__).resolve().parent.parent / "data" / "schedule.json"
XC_OUT = OUT.with_name("xc_schedule.json")

# "... For Big Apple Invite - February 6, 2026" (the entry's show/hide button)
FULL_DATE = re.compile(r"-\s*([A-Z][a-z]+ \d{1,2}, \d{4})\s*$")
# "Recap for ... on December 4, 2026 at 11:00 AM" / "... on December 4 11:00 AM"
TIME = re.compile(r"\b(\d{1,2}:\d{2} ?[AP]M)\b", re.I)


def warn(msg: str) -> None:
    print(f"::warning::schedule: {msg}", file=sys.stderr)


def text(el) -> str:
    return " ".join(el.get_text(" ", strip=True).split()) if el else ""


def entry_date(li, season: str | None) -> str | None:
    """The full date on a finished meet's show/hide button, else the visible
    "Feb 6 (Sat)" with the year from the season ("2026-27": Aug-Dec are
    2026, Jan-Jul 2027)."""
    if m := FULL_DATE.search(text(li.select_one(".sidearm-schedule-game-toggle"))):
        return dt.datetime.strptime(m.group(1), "%B %d, %Y").date().isoformat()
    shown = text(li.select_one(".sidearm-schedule-game-opponent-date"))
    m = re.match(r"([A-Z][a-z]{2})[a-z]*\.? (\d{1,2})", shown)
    if not m or not season:
        return None
    month = dt.datetime.strptime(m.group(1), "%b").month
    year = int(season[:4]) + (0 if month >= 8 else 1)
    return dt.date(year, month, int(m.group(2))).isoformat()


def parse_page(html: str, team: str) -> tuple[str | None, list[dict]]:
    soup = BeautifulSoup(html, "html.parser")
    title = text(soup.title)
    season = m.group(1) if (m := re.search(r"(\d{4}-\d{2})", title)) else None
    if season is None and (y := re.search(r"\b(\d{4})\b", title)):
        # cross country: "2026 Men's Cross Country Schedule" -> "2026-27"
        season = f"{y.group(1)}-{(int(y.group(1)) + 1) % 100:02d}"
    days: list[dict] = []
    for li in soup.select("li.sidearm-schedule-game"):
        name = text(li.select_one(".sidearm-schedule-game-opponent-name"))
        date = entry_date(li, season)
        if not name or not date:
            continue

        loc = li.select_one(".sidearm-schedule-game-location")
        parts = [text(s) for s in loc.find_all("span", recursive=False)] if loc else []
        parts = [p for p in parts if p]

        time = text(li.select_one(".sidearm-schedule-game-time"))
        if not TIME.search(time):
            labels = " ".join(a.get("aria-label", "") for a in li.select("a[aria-label]"))
            time = (t.group(1) if (t := TIME.search(labels)) else "")
        time = time.upper().replace(" ", "") if TIME.search(time) else None
        if time:
            time = re.sub(r"(AM|PM)$", r" \1", time)

        link = li.select_one(".sidearm-schedule-game-opponent-name a[href]")
        recap = li.select_one(".sidearm-schedule-game-links-recap a[href]")
        days.append({
            "name": name,
            "date": date,
            "time": time,
            "city": parts[0] if parts else None,
            "venue": parts[1] if len(parts) > 1 else None,
            "team": team,
            "info": link["href"] if link else None,
            "recap": (
                {"team": team, "date": date,
                 "url": recap["href"] if recap["href"].startswith("http") else ORIGIN + recap["href"]}
                if recap else None
            ),
            "done": "sidearm-schedule-game-completed" in (li.get("class") or []),
        })
    return season, days


def story(url: str) -> str:
    """A news story's slug: the site lists one story under two date paths."""
    return url.rstrip("/").rsplit("/", 1)[-1]


def clock(t: str) -> dt.time:
    return dt.datetime.strptime(t, "%I:%M %p").time()


def merge(days: list[dict]) -> list[dict]:
    """One entry per meet: the same name on consecutive days (and from both
    teams' pages) becomes one meet with a start and end date."""
    days = sorted(days, key=lambda d: (d["name"].lower(), d["date"]))
    meets: list[dict] = []
    for d in days:
        last = meets[-1] if meets else None
        if (
            last
            and last["name"].lower() == d["name"].lower()
            and (dt.date.fromisoformat(d["date"]) - dt.date.fromisoformat(last["end"])).days <= 1
        ):
            last["end"] = max(last["end"], d["date"])
            if d["team"] not in last["teams"]:
                last["teams"].append(d["team"])
            if d["date"] == last["start"] and d["time"]:
                # first day only; the earlier start if the teams' pages differ
                last["time"] = min(filter(None, [last["time"], d["time"]]), key=clock)
            for k in ("city", "venue", "info"):
                last[k] = last[k] or d[k]
            if d["recap"] and story(d["recap"]["url"]) not in {story(r["url"]) for r in last["recaps"]}:
                last["recaps"].append(d["recap"])
            last["done"] = last["done"] and d["done"]
            continue
        meets.append({
            "name": d["name"],
            "start": d["date"],
            "end": d["date"],
            "time": d["time"],
            "city": d["city"],
            "venue": d["venue"],
            "teams": [d["team"]],
            "info": d["info"],
            "recaps": [d["recap"]] if d["recap"] else [],
            "done": d["done"],
        })
    for m in meets:
        m["teams"].sort(key=lambda t: "mf".index(t))
        m["recaps"].sort(key=lambda r: ("mf".index(r["team"]), r["date"]))
    return sorted(meets, key=lambda m: (m["start"], m["name"]))


def fetch(session, pages: dict[str, str], source: str) -> dict | None:
    """One schedule (track or XC) from its men's and women's pages, or None
    (with a warning) when a page fails or parses as empty."""
    seasons: set[str] = set()
    days: list[dict] = []
    for team, url in pages.items():
        try:
            r = session.get(url, timeout=30)
            r.raise_for_status()
        except requests.RequestException as e:
            warn(f"couldn't fetch {url} ({e}); keeping the current schedule")
            return None
        season, found = parse_page(r.text, team)
        if not found:
            warn(f"no meets found on {url} (layout change?); keeping the current schedule")
            return None
        if season:
            seasons.add(season)
        days += found
    return {
        "season": sorted(seasons)[-1] if seasons else None,
        "source": source,
        "meets": merge(days),
    }


def write(out: dict, path: pathlib.Path) -> None:
    new = json.dumps(out, indent=2, ensure_ascii=False) + "\n"
    old = path.read_text("utf-8") if path.exists() else None
    if new == old:
        print(f"{path.name}: unchanged ({len(out['meets'])} meets)")
        return
    path.write_text(new, "utf-8")
    print(f"{path.name}: wrote {len(out['meets'])} meets for {out['season']}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="print, don't write")
    args = ap.parse_args(argv)

    session = requests.Session()
    session.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "en-US,en;q=0.9"})
    for pages, source, path in (
        (PAGES, "https://stevensducks.com (men's and women's track & field schedules)", OUT),
        (XC_PAGES, "https://stevensducks.com (men's and women's cross country schedules)", XC_OUT),
    ):
        out = fetch(session, pages, source)
        if out is None:
            continue
        if args.check:
            print(json.dumps(out, indent=2))
        else:
            write(out, path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
