"""TEMPORARY (docs/XC_PLAN.md, Phase 0): save sample TFRRS cross country pages.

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


def main() -> int:
    OUT.mkdir(exist_ok=True)
    from bs4 import BeautifulSoup

    known = {a["athlete_id"]: a for a in json.loads((ROOT / "data/athletes.json").read_text())}
    known_names = {(a["first_name"].lower(), a["last_name"].lower(), a["sex"]): a["athlete_id"]
                   for a in known.values()}

    roster: dict[int, tuple[str, str, str]] = {}  # id -> (name, sex, page)
    meets: dict[int, str] = {}
    oldest_ids: list[int] = []
    for sex, url in XC_TEAM.items():
        html = save(f"team_{sex}_current.html", url, get(url))
        if not html:
            continue
        sel = BeautifulSoup(html, "html.parser").find("select", attrs={"name": "config_hnd"})
        opts = [(o.get("value"), o.get_text(strip=True)) for o in (sel.find_all("option") if sel else [])]
        manifest["team_pages"].append({"sex": sex, "years": opts})
        pages = [("current", html)]
        if opts:
            for label, (val, text) in (("middle", opts[len(opts) // 2]), ("oldest", opts[-1])):
                h = save(f"team_{sex}_{label}.html", f"{url}?config_hnd={val}",
                         get(f"{url}?config_hnd={val}"))
                if h:
                    pages.append((f"{label} {text}", h))
        for page, h in pages:
            for aid, name in links(h, ATHLETE).items():
                roster.setdefault(aid, (name, sex, page))
                if page.startswith("oldest"):
                    oldest_ids.append(aid)
            meets.update(links(h, XC_MEET))

    # Classify the XC roster against the track data.
    both, split, xc_only = [], [], []
    for aid, (name, sex, page) in roster.items():
        if aid in known:
            both.append(aid)
            continue
        parts = name.replace(",", " ").split()
        # TFRRS rosters print "LAST, FIRST"; try both orders.
        keys = set()
        if len(parts) >= 2:
            keys = {(parts[-1].lower(), parts[0].lower(), sex.upper()),
                    (parts[0].lower(), parts[-1].lower(), sex.upper())}
        hit = next((known_names[k] for k in keys if k in known_names), None)
        (split if hit else xc_only).append((aid, hit))
    manifest["notes"].append(
        f"XC roster ids seen: {len(roster)}; same id as track: {len(both)}; "
        f"name matches a track id: {len(split)}; XC-only: {len(xc_only)}")
    manifest["split_candidates"] = [
        {"xc_id": a, "track_id": t, "name": roster[a][0]} for a, t in split]
    manifest["xc_only"] = [{"xc_id": a, "name": roster[a][0], "page": roster[a][2]} for a, _ in xc_only]

    picks: list[tuple[int, str]] = []
    mick = next((a for a, _ in split if "barbi" in roster[a][0].lower()), None)
    if mick:
        picks += [(mick, "split: Mick Barbi XC id"), (8327859, "split: Mick Barbi track id")]
    else:
        manifest["notes"].append("Mick Barbi not found among split candidates")
        picks.append((8327859, "Mick Barbi track id (XC id not found)"))
    for sex in ("m", "f"):
        b = next((a for a in both if roster[a][1] == sex and a not in dict(picks)), None)
        if b:
            picks.append((b, f"same id track+XC ({sex})"))
    other_split = next((a for a, _ in split if a != mick), None)
    if other_split:
        picks.append((other_split, "split: another XC id"))
    if xc_only:
        picks.append((xc_only[0][0], "XC-only"))
    old = next((a for a in oldest_ids if a not in dict(picks)), None)
    if old:
        picks.append((old, "from the oldest XC roster"))

    for aid, why in picks:
        url = f"{tfrrs.TFRRS_BASE}/athletes/{aid}"
        h = save(f"athlete_{aid}.html", url, get(url))
        manifest["athletes"].append({"id": aid, "why": why, "name": roster.get(aid, ("?",))[0]})
        if h:
            meets.update(links(h, XC_MEET))

    manifest["all_xc_meets_seen"] = {str(k): v for k, v in sorted(meets.items())}

    def pick(pat: str, avoid: set[int]) -> int | None:
        return next((m for m, n in sorted(meets.items(), reverse=True)
                     if re.search(pat, n, re.I) and m not in avoid), None)

    chosen: dict[int, str] = {}
    for pat, why in ((r"NCAA.*Champ", "NCAA championship"),
                     (r"Region", "NCAA regional"),
                     (r"(MAC|Middle Atlantic|Empire 8).*Champ|Champ.*(MAC|Empire)", "conference champs"),
                     (r"Invit|Classic|Open", "invitational")):
        m = pick(pat, set(chosen))
        if m:
            chosen[m] = why
    oldest_meet = min(meets) if meets else None
    if oldest_meet and oldest_meet not in chosen:
        chosen[oldest_meet] = "oldest meet id seen"
    for mid, why in chosen.items():
        url = f"{tfrrs.TFRRS_BASE}/results/xc/{mid}/"
        save(f"meet_{mid}.html", url, get(url))
        manifest["meets"].append({"id": mid, "why": why, "name": meets[mid]})

    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=1))
    print(json.dumps({k: v for k, v in manifest.items() if k != "all_xc_meets_seen"}, indent=1)[:6000])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
