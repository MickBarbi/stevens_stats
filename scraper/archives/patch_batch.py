#!/usr/bin/env python3
"""Edit one clipping in its batch file, leaving every other byte alone.

    python patch_batch.py FIX.json

FIX.json is one object, or a list of them:

    {"deck": "Stevens XCTF Stute Archives 80s", "slide": 4,
     "headline_starts": "Track Team",          # only if the slide has several
     "set": {"transcription": "...", "names": [...], "confidence_notes": null,
             "scan": {"issue": 12965, "page": 12958, "page_no": 8}}}

Only the matched clipping's object is re-serialised (2-space JSON, like the
batches), so a fix's diff is that clipping and nothing else. Re-run
build_archives.py afterwards.
"""

from __future__ import annotations

import json
import pathlib
import sys

BATCHES = pathlib.Path(__file__).resolve().parent / "batches"


def _objects(raw: str) -> list[tuple[int, int]]:
    """(start, end) of each top-level object in a JSON array, by brace matching."""
    spans, depth, start, in_str, esc = [], 0, 0, False, False
    for i, ch in enumerate(raw):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        elif ch == '"':
            in_str = True
        elif ch == "{":
            if depth == 0:
                start = i
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                spans.append((start, i + 1))
    return spans


def apply(fix: dict) -> str:
    for f in sorted(BATCHES.glob("*.json")):
        with f.open(encoding="utf-8", newline="") as fh:  # keep CRLF files CRLF
            raw = fh.read()
        items = json.loads(raw)
        # "<field>_starts" keys (headline_starts, transcription_starts, ...)
        # pick one of several clippings on a slide
        starts = {k[:-7]: v for k, v in fix.items() if k.endswith("_starts")}
        hits = [k for k, r in enumerate(items)
                if r.get("deck") == fix["deck"] and r.get("slide") == fix["slide"]
                and all((r.get(f) or "").startswith(v) for f, v in starts.items())]
        if not hits:
            continue
        if len(hits) > 1:
            raise SystemExit(f"{len(hits)} clippings match {fix['deck']} slide {fix['slide']}; add headline_starts")
        k = hits[0]
        spans = _objects(raw)
        assert len(spans) == len(items), f"{f.name}: object scan out of step"
        s, e = spans[k]
        obj = {**items[k], **fix["set"]}
        nl = "\r\n" if "\r\n" in raw else "\n"
        body = json.dumps(obj, indent=2, ensure_ascii=False).replace("\n", "\n  ").replace("\n", nl)
        f.write_text(raw[:s] + body + raw[e:], encoding="utf-8", newline="")
        json.loads(f.read_text("utf-8"))  # still valid
        return f"{f.name}: {fix['deck']} slide {fix['slide']} <- {', '.join(fix['set'])}"
    raise SystemExit(f"no clipping at {fix['deck']} slide {fix['slide']}")


def main(argv: list[str]) -> int:
    data = json.loads(pathlib.Path(argv[0]).read_text("utf-8"))
    for fix in data if isinstance(data, list) else [data]:
        print(apply(fix))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
