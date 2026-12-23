"""Reading the hand-kept correction files (athlete_aliases.csv,
performance_owners.csv, meet_seasons.csv, list_marks.csv, xc_courses.csv,
xc_status.csv, xc_distances.csv, venue_coords.csv), one way for all of them:

- a line whose first non-blank character is "#" is a comment, and blank
  lines are skipped; a "#" later in a line is data (notes say "Invitational
  #1"), so a comment always takes a line of its own
- every value is stripped of surrounding spaces; a missing column is ""
- a file that doesn't exist reads as no rows
- a row that can't be used stops the run (`bad`), naming the file and the
  row, so a typo is fixed rather than silently ignored
"""

from __future__ import annotations

import csv
import pathlib
import sys


def read_rows(path: pathlib.Path, fieldnames: list[str] | None = None) -> list[dict[str, str]]:
    """The file's rows as dicts. Without `fieldnames`, its first (non-comment)
    line is the header; with them, every line is a row (headerless files)."""
    if not path.exists():
        return []
    with path.open(encoding="utf-8", newline="") as fh:
        lines = [ln for ln in fh if ln.strip() and not ln.lstrip().startswith("#")]
    return [
        {k: (v or "").strip() for k, v in r.items() if k is not None}
        for r in csv.DictReader(lines, fieldnames=fieldnames)
    ]


def bad(path: pathlib.Path, why: str, row: dict) -> None:
    """Stop the run over a row that can't be used."""
    sys.exit(f"{path.name}: {why} ({row})")
