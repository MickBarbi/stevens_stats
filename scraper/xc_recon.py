"""TEMPORARY (docs/XC_PLAN.md, Phase 0): save sample TFRRS cross country pages.

Pass 2 (pass 1 is in git history): every XC roster 2012-2026 and the
athletes and meets pass 1 missed.

TFRRS blocks the dev container, so the xc-recon workflow runs this on GitHub,
then tars the pages up so they can be read locally. Delete this file and the
workflow once Phase 0 is done.

Saves to recon/:
  team_{m,f}_*.html  - XC team pages: current year, a middle year, the oldest
  athlete_*.html     - athletes: track+XC on one id, split ids (Mick Barbi),
                       XC-only, one from the oldest roster
  meet_*.html        - XC meets: a conference champs, a regional, an invite,
                       plus the NCAA champs if Stevens ran it
  manifest.json      - what was picked and why
"""

from __future__ import annotations

import json
import pathlib
import re
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import tfrrs  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "recon"
XC_TEAM = {
    "m": f"{tfrrs.TFRRS_BASE}/teams/xc/NJ_college_m_Stevens.html",
    "f": f"{tfrrs.TFRRS_BASE}/teams/xc/NJ_college_f_Stevens.html",
}
ATHLETE = re.compile(r"/athletes/(\d+)")
XC_MEET = re.compile(r"/results/xc/(\d+)/")

manifest: dict = {"team_pages": [], "athletes": [], "meets": [], "notes": []}


def get(url: str) -> str | None:
    for attempt in range(1, 5):
        try:
            r = tfrrs._session.get(url, timeout=tfrrs.REQUEST_TIMEOUT)
        except Exception as exc:  # noqa: BLE001
            print(f"  ! {exc.__class__.__name__} {url}")
            time.sleep(5 * attempt)
            continue
        if r.status_code == 200:
            time.sleep(tfrrs.REQUEST_DELAY)
            return r.text
        print(f"  ! HTTP {r.status_code} {url}")
        time.sleep(5 * attempt)
    return None


def save(name: str, url: str, html: str | None) -> str | None:
    if html is None:
        manifest["notes"].append(f"FAILED {name} {url}")
        return None
    (OUT / name).write_text(html, encoding="utf-8")
    print(f"  saved {name} ({len(html) // 1024} KB) {url}")
    return html


def links(html: str, pat: re.Pattern) -> dict[int, str]:
    """id -> link text for every <a href> matching pat (first text wins)."""
    from bs4 import BeautifulSoup

    out: dict[int, str] = {}
    for a in BeautifulSoup(html, "html.parser").find_all("a", href=True):
        m = pat.search(a["href"])
        if m:
            text = " ".join(a.get_text(" ", strip=True).split())
            out.setdefault(int(m.group(1)), text or a["href"])
    return out


XC_YEARS = {  # config_hnd of each XC season on the team page (pass 1)
    2026: 442, 2025: 398, 2024: 350, 2023: 305, 2022: 266, 2021: 224, 2020: 197,
    2019: 169, 2018: 140, 2017: 117, 2016: 98, 2015: 80, 2014: 63, 2013: 45, 2012: 27,
}


def main() -> int:
    """Pass 2: every XC roster, then the athletes and meets pass 1 missed."""
    OUT.mkdir(exist_ok=True)
    from bs4 import BeautifulSoup

    known = {a["athlete_id"]: a for a in json.loads((ROOT / "data/athletes.json").read_text())}
    rosters = []  # {year, sex, id, name, class}
    for year, hnd in XC_YEARS.items():
        for sex, url in XC_TEAM.items():
            html = get(f"{url}?config_hnd={hnd}")
            if not html:
                manifest["notes"].append(f"FAILED roster {year} {sex}")
                continue
            soup = BeautifulSoup(html, "html.parser")
            for table in soup.find_all("table"):
                head = [c.get_text(strip=True).upper() for c in table.find("tr").find_all(["th", "td"])]
                if head[:2] != ["NAME", "YEAR"]:
                    continue
                for tr in table.find_all("tr")[1:]:
                    a = tr.find("a", href=ATHLETE)
                    tds = tr.find_all("td")
                    if a:
                        rosters.append({"year": year, "sex": sex, "id": int(ATHLETE.search(a["href"]).group(1)),
                                        "name": " ".join(a.get_text(" ", strip=True).split()),
                                        "class": tds[1].get_text(strip=True) if len(tds) > 1 else None,
                                        "on_track_site": int(ATHLETE.search(a["href"]).group(1)) in known})
    (OUT / "xc_rosters.json").write_text(json.dumps(rosters, indent=0))
    print(f"roster rows: {len(rosters)}; ids: {len({r['id'] for r in rosters})}")

    # Athletes: Mick's XC id, every XC id not on the site (up to 12), and
    # the oldest roster's first two runners.
    picks: dict[int, str] = {}
    for r in rosters:
        if "barbi" in r["name"].lower():
            picks.setdefault(r["id"], "Mick Barbi (XC roster)")
    for r in sorted(rosters, key=lambda r: r["year"]):
        if not r["on_track_site"] and len(picks) < 14:
            picks.setdefault(r["id"], f"not on the site ({r['year']})")
    for r in [r for r in rosters if r["year"] == 2012][:2]:
        picks.setdefault(r["id"], "2012 roster")
    meets: dict[int, str] = {}
    for aid, why in picks.items():
        url = f"{tfrrs.TFRRS_BASE}/athletes/{aid}"
        h = save(f"athlete_{aid}.html", url, get(url))
        manifest["athletes"].append({"id": aid, "why": why})
        if h:
            meets.update(links(h, XC_MEET))
    manifest["xc_meets_seen_pass2"] = {str(k): v for k, v in sorted(meets.items())}
    for mid in sorted(meets)[:2]:  # the two oldest XC meets seen
        save(f"meet_{mid}.html", f"{tfrrs.TFRRS_BASE}/results/xc/{mid}/",
             get(f"{tfrrs.TFRRS_BASE}/results/xc/{mid}/"))
        manifest["meets"].append({"id": mid, "why": "oldest seen", "name": meets[mid]})
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
    print(json.dumps(manifest, indent=1)[:4000])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
