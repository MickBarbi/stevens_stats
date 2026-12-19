"""Turn the transcribed Stute clippings (batches/*.json) into the site's
data/archives.json.

    python scraper/archives/build_archives.py

The batches are the source (see README.md for how they were made); this only
reshapes them for the site, so re-run it after editing or adding a batch.

- Drops photo-only clippings (a caption that doesn't stand alone) and any
  without a transcription.
- Drops repeats: the same clipping in two decks (same date and headline, or
  the same date and the same opening text).
- Gives every clipping a stable id from its date and headline (used in its
  URL, /history/archives/<id>), and a headline when the clipping had none
  (its meet, else the start of its summary).
- Applies corrections.json first: splits a slide holding two articles, merges
  an article split across two slides back into one, drops known repeats the
  automatic check can't catch.
- Sorts oldest first.
"""

from __future__ import annotations

import json
import pathlib
import re

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent.parent / "data" / "archives.json"
CORRECTIONS = HERE / "corrections.json"

KEEP = ("date", "date_confidence", "sport", "names", "meet_or_event", "summary",
        "transcription", "notability", "notability_note", "confidence_notes",
        "deck", "slide", "scan")


def slug(text: str, words: int = 8) -> str:
    s = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return "-".join(s.split("-")[:words]) or "clipping"


KINDS = ("editorial", "column", "appeal", "notice", "announcement", "update",
         "report", "letter", "note")
SPORT_WORD = {"cross_country": "Cross country", "track_field": "Track",
              "both": "Track and cross country"}


def headline_for(r: dict) -> tuple[str, bool]:
    """(headline, whether it was made up here)."""
    if (r.get("headline") or "").strip():
        return r["headline"].strip(), False
    if (r.get("meet_or_event") or "").strip():
        return r["meet_or_event"].strip(), True
    # No headline or event: label it by sport and kind ("Cross country
    # editorial") rather than cut the summary off mid-sentence; the card
    # shows the summary right under it.
    summary = (r.get("summary") or "").lower()
    kind = next((k for k in KINDS if re.search(rf"\b{k}", summary[:60])), "note")
    sport = SPORT_WORD.get(r.get("sport") or "", "Athletics")
    return f"{sport} {kind}", True


HIGHLIGHT = ("record", "championship", "both")
# confidence-note clauses that only describe the split, stale once merged
SPLIT_NOTE = re.compile(r"continu|ends mid-sentence|explicitly labeled|tail end of|not a separate article|carries no headline", re.I)


def _find(rows: list[dict], c: dict, slide_key: str = "slide") -> dict:
    hits = [r for r in rows
            if r.get("deck") == c["deck"] and r.get("slide") == c[slide_key]
            # "<into|from>_headline_starts" (or "headline_starts") picks one of
            # several clippings on the same slide
            and (r.get("headline") or "").startswith(
                c.get(f"{slide_key}_headline_starts", c.get("headline_starts", "")))]
    if len(hits) != 1:
        raise SystemExit(f"corrections.json: {len(hits)} clippings match {c!r} ({slide_key}); need exactly 1")
    return hits[0]


def _notes(*notes: str | None) -> str | None:
    keep = [part for n in notes if n
            for part in re.split(r"(?<=[.;])\s+", n) if not SPLIT_NOTE.search(part)]
    # a kept clause may have been the back half of a "...; ..." sentence
    keep = [(p[0].upper() + p[1:]).rstrip(";") + ("" if p.rstrip(";").endswith(".") else ".")
            for p in keep]
    return " ".join(keep) or None


def apply_corrections(rows: list[dict]) -> list[dict]:
    if not CORRECTIONS.exists():
        return rows
    fix = json.loads(CORRECTIONS.read_text("utf-8"))

    for c in fix.get("split", []):
        r = _find(rows, c)
        head, sep, tail = r["transcription"].partition(c["at"])
        if not sep:
            raise SystemExit(f"corrections.json: {c['at']!r} not in {c['deck']} slide {c['slide']}")
        new = {**r, **c["new"], "transcription": (sep + tail).strip()}
        r["transcription"] = head.strip()
        # each half keeps the names that appear in its own text
        new["names"] = [n for n in r["names"] if n.split()[-1] in new["transcription"]]
        r["names"] = [n for n in r["names"] if n.split()[-1] in r["transcription"]]
        rows.append(new)

    for c in fix.get("merge", []):
        a, b = _find(rows, c, "into"), _find(rows, c, "from")
        # the seam is mid-sentence or mid-table: a space, unless a paragraph ended
        joiner = "\n\n" if re.search(r"[.!?:”\"]\s*$", a["transcription"]) else " "
        a["transcription"] = a["transcription"].rstrip() + joiner + b["transcription"].lstrip()
        a["names"] = list(dict.fromkeys((a.get("names") or []) + (b.get("names") or [])))
        a["confidence_notes"] = _notes(a.get("confidence_notes"), b.get("confidence_notes"))
        if b.get("notability") in HIGHLIGHT and a.get("notability") not in HIGHLIGHT:
            a["notability"], a["notability_note"] = b["notability"], b.get("notability_note")
        rows.remove(b)

    for c in fix.get("drop", []):
        rows.remove(_find(rows, c))
    return rows


def main() -> int:
    rows: list[dict] = []
    for f in sorted((HERE / "batches").glob("*.json")):
        rows += json.loads(f.read_text("utf-8"))
    rows = apply_corrections(rows)

    out: list[dict] = []
    seen: set[tuple] = set()
    ids: set[str] = set()
    dropped = {"photo_only": 0, "no text": 0, "repeat": 0}
    for r in sorted(rows, key=lambda r: (r.get("date") or "", r.get("deck") or "", r.get("slide") or 0)):
        if r.get("notability") == "photo_only":
            dropped["photo_only"] += 1
            continue
        text = (r.get("transcription") or "").strip()
        if not text:
            dropped["no text"] += 1
            continue
        headline, made_up = headline_for(r)
        opening = re.sub(r"\W+", "", text.lower())[:120]
        keys = {(r.get("date"), opening)}
        if not made_up:
            keys.add((r.get("date"), headline.lower()))
        if keys & seen:
            dropped["repeat"] += 1
            continue
        seen |= keys

        base = f"{(r.get('date') or 'undated')}-{slug(headline)}"
        cid, n = base, 2
        while cid in ids:
            cid, n = f"{base}-{n}", n + 1
        ids.add(cid)

        item = {"id": cid, "headline": headline}
        if made_up:
            item["headline_added"] = True  # not printed on the clipping
        item.update({k: r.get(k) for k in KEEP})
        if not item["scan"]:
            del item["scan"]  # only clippings checked against the scan have one
        item["transcription"] = text
        item["names"] = [n.strip() for n in (r.get("names") or []) if n and n.strip()]
        out.append(item)

    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{len(rows)} clippings -> {len(out)} in {OUT.relative_to(HERE.parent.parent)}"
          f" (dropped {dropped})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
