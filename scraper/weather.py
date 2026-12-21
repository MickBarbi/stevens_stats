"""Race-day weather for cross country and outdoor track meets.

    python weather.py                 # fetch what's missing (venues, then weather)
    python weather.py --limit 5       # at most 5 new meets (smoke test)
    python weather.py --meet 26485    # forget one meet and fetch it again

Historical conditions from Open-Meteo's archive API
(archive-api.open-meteo.com: no key, hourly data back to 1940 from the ERA5
reanalysis), so a meet from 2006 gets the same treatment as last weekend's.
These are model estimates for the area (a grid cell a few miles to ~15 miles
across), not a reading from a station at the course; the site says so.

For every XC meet (data/xc_meets.json) and every outdoor track meet (the
outdoor results in data/performances.json) this keeps, per race day, a
summary of the race window:

    from, to   the window, local time ("10:00", "13:00")
    timed      true when the window starts at the meet's scheduled time
               (stevensducks.com schedule; only this season's meets have
               one), false for the typical window: XC 10:00-13:00, track
               11:00-17:00
    lo, hi     temperature range, deg F
    feels      the "feels like" temperature at the warmest hour, deg F,
               only when it differs from the real one by 3 deg or more
    hum        mean relative humidity, %
    wind       mean wind speed, mph; dir: its compass direction ("NW");
               gust: the strongest gust, mph
    precip     total precipitation, inches (rain + melted snow)
    sky        "clear" | "partly cloudy" | "cloudy" | "fog" | "drizzle" |
               "rain" | "heavy rain" | "snow" | "thunderstorms": the worst
               weather in the window, or the cloud cover if it was dry

Where the meet was: XC meets use their course (xc_courses.csv); a track
meet's venue is read once from its TFRRS page header. venue_coords.csv maps
each venue text to coordinates; a venue missing from it is listed at the end
of the run (with its meets) and skipped until it's added.

Reads   ../data/xc_meets.json, ../data/performances.json,
        ../data/schedule.json, ../data/xc_schedule.json (start times)
        venue_coords.csv
Writes  ../data/weather.json   {meet_id: {sport, venue, days: {date: {...}}}}

Like relays.json, the file is a committed cache. A day is fetched once,
when it's at least 6 days old (the archive's final data lags by about 5
days), and never again; the venue of a track meet is fetched once. Change a
venue's coordinates and use --meet to refetch its meets.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
import math
import pathlib
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import requests

import tfrrs

HERE = pathlib.Path(__file__).resolve().parent
DATA = HERE.parent / "data"
OUT = DATA / "weather.json"
COORDS = HERE / "venue_coords.csv"

API = "https://archive-api.open-meteo.com/v1/archive"
HOURLY = [
    "temperature_2m", "apparent_temperature", "relative_humidity_2m",
    "precipitation", "rain", "snowfall", "weather_code", "cloud_cover",
    "wind_speed_10m", "wind_direction_10m", "wind_gusts_10m",
]
LAG_DAYS = 6
WINDOW = {"xc": (10, 13), "track": (11, 17)}  # typical race window, local hours
SPAN = {"xc": 3, "track": 6}                  # hours from a scheduled start
_MEET_LINK = re.compile(r"/results/(\d+)/")


# ---------------------------------------------------------------------------
# Inputs
# ---------------------------------------------------------------------------
def outdoor_meets() -> dict[str, dict]:
    """meet_id -> {name, days} for the outdoor track meets on the site."""
    out: dict[str, dict] = {}
    for p in json.loads((DATA / "performances.json").read_text("utf-8")):
        if p["season"] != "o":
            continue
        m = _MEET_LINK.search(p.get("result_link") or "")
        if not m:
            continue
        cur = out.setdefault(m.group(1), {"name": p["result_link"].split("/")[6], "days": set()})
        cur["days"].add(p["date"])
    return out


def xc_meets() -> dict[str, dict]:
    meets = json.loads((DATA / "xc_meets.json").read_text("utf-8"))
    return {mid: {"name": m["meet"], "days": {m["date"]}, "venue": m.get("course")}
            for mid, m in meets.items()}


def load_coords() -> dict[str, tuple[float, float]]:
    out = {}
    with COORDS.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(l for l in f if not l.startswith("#")):
            out[row["venue"].strip()] = (float(row["lat"]), float(row["lon"]))
    return out


def scheduled_starts() -> dict[tuple[str, str], str]:
    """(sport, date) -> "HH:MM" from this season's schedules, for a date with
    exactly one timed meet (two meets on a day: no way to tell which)."""
    seen: dict[tuple[str, str], list[str]] = {}
    for name, sport in (("schedule.json", "track"), ("xc_schedule.json", "xc")):
        path = DATA / name
        if not path.exists():
            continue
        for m in json.loads(path.read_text("utf-8"))["meets"]:
            hm = _clock(m.get("time"))
            seen.setdefault((sport, m["start"]), []).append(hm)
    return {k: v[0] for k, v in seen.items() if len(v) == 1 and v[0]}


def _clock(text: str | None) -> str | None:
    m = re.match(r"\s*(\d{1,2}):(\d{2})\s*([AP])\.?M", text or "", re.I)
    if not m:
        return None
    h = int(m.group(1)) % 12 + (12 if m.group(3).upper() == "P" else 0)
    return f"{h:02d}:{m.group(2)}"


def track_venue(mid: str) -> str | None:
    """The venue text from a track meet's TFRRS header ("Stockton College -
    Pomona, NJ"), or None."""
    soup = tfrrs.fetch(f"{tfrrs.TFRRS_BASE}/results/{mid}")
    if soup is None:
        return None
    cells = [c.get_text(" ", strip=True) for c in soup.select(".panel-heading-normal-text")]
    cells = [c for c in cells if c and c != "|"]
    # [date, venue, "Men | Women"]; a meet with no venue has [date, ...]
    if len(cells) > 1 and not re.match(r"^(Men|Women)\b", cells[1]):
        return re.sub(r"\s+", " ", cells[1])
    return ""


# ---------------------------------------------------------------------------
# Weather
# ---------------------------------------------------------------------------
_COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
            "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]


def compass(deg: float) -> str:
    return _COMPASS[round(deg / 22.5) % 16]


def sky(codes: list[int], cloud: float) -> str:
    """The worst weather in the window (WMO codes), else the cloud cover."""
    worst = max(codes) if codes else 0
    if worst >= 95:
        return "thunderstorms"
    if worst in (71, 73, 75, 77, 85, 86):
        return "snow"
    if worst in (65, 67, 82):
        return "heavy rain"
    if worst in (61, 63, 66, 80, 81):
        return "rain"
    if worst in (51, 53, 55, 56, 57):
        return "drizzle"
    if worst in (45, 48):
        return "fog"
    if cloud < 25:
        return "clear"
    if cloud < 70:
        return "partly cloudy"
    return "cloudy"


def window(sport: str, date: str, starts: dict) -> tuple[int, int, bool]:
    start = starts.get((sport, date))
    if start:
        h = int(start[:2]) + (1 if int(start[3:]) >= 30 else 0)
        h = min(h, 23 - 1)
        return h, min(h + SPAN[sport], 24), True
    lo, hi = WINDOW[sport]
    return lo, hi, False


class QuotaError(Exception):
    """Open-Meteo's free daily/hourly request limit; stop and try next run."""


def fetch_day(lat: float, lon: float, date: str) -> dict | None:
    params = {
        "latitude": lat, "longitude": lon, "start_date": date, "end_date": date,
        "hourly": ",".join(HOURLY), "timezone": "auto",
        "temperature_unit": "fahrenheit", "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
    }
    for attempt in range(1, 4):
        try:
            t = time.monotonic()
            r = requests.get(API, params=params, timeout=20)
            took = time.monotonic() - t
            if took > 5:
                print(f"    (slow answer: {took:.0f}s)")
        except requests.RequestException as exc:
            print(f"    ! {exc.__class__.__name__} (try {attempt}/3)")
            time.sleep(5 * attempt)
            continue
        if r.status_code == 200:
            time.sleep(0.3)
            return r.json().get("hourly")
        if "limit exceeded" in r.text.lower():
            raise QuotaError(r.text[:200])
        print(f"    ! HTTP {r.status_code}: {r.text[:200]} (try {attempt}/3)")
        time.sleep(10 * attempt)
    return None


def summarize(hourly: dict, lo: int, hi: int, timed: bool) -> dict | None:
    idx = [i for i, t in enumerate(hourly["time"]) if lo <= int(t[11:13]) < hi]
    col = {k: [hourly[k][i] for i in idx] for k in HOURLY}
    temps = [t for t in col["temperature_2m"] if t is not None]
    if not temps:
        return None
    warm = max(range(len(idx)), key=lambda i: col["temperature_2m"][i] or -999)
    feels = col["apparent_temperature"][warm]
    ws = [w for w in col["wind_speed_10m"] if w is not None]

    u = sum(-w * math.sin(math.radians(d)) for w, d in
            zip(col["wind_speed_10m"], col["wind_direction_10m"]) if w is not None and d is not None)
    v = sum(-w * math.cos(math.radians(d)) for w, d in
            zip(col["wind_speed_10m"], col["wind_direction_10m"]) if w is not None and d is not None)
    hums = [h for h in col["relative_humidity_2m"] if h is not None]
    clouds = [c for c in col["cloud_cover"] if c is not None]
    out = {
        "from": f"{lo:02d}:00", "to": f"{hi % 24:02d}:00", "timed": timed,
        "lo": round(min(temps)), "hi": round(max(temps)),
        "hum": round(sum(hums) / len(hums)) if hums else None,
        "wind": round(sum(ws) / len(ws)) if ws else None,
        "dir": compass((math.degrees(math.atan2(-u, -v)) + 360) % 360) if ws else None,
        "gust": round(max((g for g in col["wind_gusts_10m"] if g is not None), default=0)) or None,
        "precip": round(sum(p for p in col["precipitation"] if p is not None), 2),
        "sky": sky([c for c in col["weather_code"] if c is not None],
                   sum(clouds) / len(clouds) if clouds else 0),
    }
    if feels is not None and abs(feels - max(temps)) >= 3:
        out["feels"] = round(feels)
    return out


def save(cache: dict) -> None:
    OUT.write_text(json.dumps(dict(sorted(cache.items(), key=lambda kv: int(kv[0]))),
                              indent=1, ensure_ascii=False) + "\n", encoding="utf-8")


# ---------------------------------------------------------------------------
def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--limit", type=int, default=0, help="at most N new meets")
    ap.add_argument("--meet", action="append", default=[], help="refetch this meet id")
    ap.add_argument("--workers", type=int, default=4, help="days fetched at once")
    ap.add_argument("--max-minutes", type=float, default=0,
                    help="stop fetching after this long (what's fetched is kept)")
    args = ap.parse_args(argv)

    cache: dict = json.loads(OUT.read_text("utf-8")) if OUT.exists() else {}
    for mid in args.meet:
        cache.pop(mid, None)
    coords = load_coords()
    starts = scheduled_starts()
    cutoff = (dt.date.today() - dt.timedelta(days=LAG_DAYS)).isoformat()

    meets = {**{k: {**v, "sport": "track"} for k, v in outdoor_meets().items()},
             **{k: {**v, "sport": "xc"} for k, v in xc_meets().items()}}
    no_coords: dict[str, list[str]] = {}
    new = fetched = 0
    stopped = False
    t0 = time.monotonic()
    jobs: list[tuple] = []
    for mid, m in sorted(meets.items(), key=lambda kv: max(kv[1]["days"]), reverse=True):
        entry = cache.get(mid)
        if entry is None:
            if args.limit and new >= args.limit:
                continue
            venue = m.get("venue") if m["sport"] == "xc" else track_venue(mid)
            if venue is None and m["sport"] == "track":
                print(f"  ! {mid} {m['name']}: meet page didn't load; next run")
                continue
            entry = {"sport": m["sport"], "venue": venue or None, "days": {}}
            new += 1
        if m["sport"] == "xc":  # the course can be filled in or fixed later
            entry["venue"] = m.get("venue")
        cache[mid] = entry
        venue = entry["venue"]
        if not venue:
            continue
        if venue not in coords:
            no_coords.setdefault(venue, []).append(f"{mid} {min(m['days'])} {m['name']}")
            continue
        lat, lon = coords[venue]
        for day in sorted(m["days"]):
            if day not in entry["days"] and day <= cutoff:
                jobs.append((mid, day, lat, lon, m["sport"], m["name"]))

    # Fetch a few days at a time (the archive can take many seconds to answer
    # one), checking the time budget and request limit between batches.
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        for i in range(0, len(jobs), args.workers * 2):
            if args.max_minutes and time.monotonic() - t0 > args.max_minutes * 60:
                print(f"  time budget ({args.max_minutes:g} min) used; the rest waits for the next run")
                stopped = True
                break
            batch = jobs[i:i + args.workers * 2]
            futures = {pool.submit(fetch_day, lat, lon, day): (mid, day, sport, name)
                       for mid, day, lat, lon, sport, name in batch}
            for fut, (mid, day, sport, name) in futures.items():
                try:
                    hourly = fut.result()
                except QuotaError as exc:
                    print(f"  ! Open-Meteo request limit: {exc}; the rest waits for the next run")
                    stopped = True
                    continue
                if hourly is None:
                    continue
                s = summarize(hourly, *window(sport, day, starts))
                if s:
                    cache[mid]["days"][day] = s
                    fetched += 1
                    print(f"  {mid} {day} {name[:40]}: {s['lo']}-{s['hi']}F "
                          f"{s['sky']}, wind {s['wind']} {s['dir']}")
            save(cache)
            if stopped:
                break

    save(cache)
    print(f"\n{fetched} day(s) fetched in {time.monotonic() - t0:.0f}s"
          f"{' (stopped early; the next run continues)' if stopped else ''}")
    if no_coords:
        print(f"\n{len(no_coords)} venue(s) with no coordinates in venue_coords.csv:")
        for venue, ms in sorted(no_coords.items()):
            print(f"  {venue!r}: {'; '.join(ms[:3])}{' ...' if len(ms) > 3 else ''}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
