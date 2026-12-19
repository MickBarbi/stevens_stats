# Stevens archives extraction

Working notes for pulling structured data out of the 7 Google Slides decks of
scanned newspaper clippings (Stevens XC/T&F, pre-1920s–2000s), plus a script
for searching the source archive site directly. This directory keeps the
process consistent and the output somewhere durable.

## Reading the scans now: IIIF + local OCR

Since late 2026 the archive site sits behind a Cloudflare browser check, so
`search_cdm.py` (section 0) gets 403s from scripts. The site's IIIF image
service is still open, and these tools work through it:

```sh
python iiif.py index                       # date -> issue index (iiif_index.json, committed)
python iiif.py sheet 1980-05-02 out.jpg    # an issue's pages side by side
python ocr.py locate --flagged -j 4        # find each clipping's page (Tesseract, cached
                                           #   in data/ocr/, git-ignored) -> data/ocr_locate.json
python ocr.py report <clipping-id> ...     # OCR text at each [gap] and past a cut-off end
python ocr.py zoom <page_id> "a few words" out.jpg   # crop the scan around a phrase
python patch_batch.py fix.json             # edit one clipping in its batch file in place
python apply_scan_links.py                 # bulk "scan" links from ocr_locate.json
```

Needs Tesseract (`winget install UB-Mannheim.TesseractOCR`) and Pillow. A
clipping checked against its page gets `"scan": {issue, page, page_no}` in its
batch entry; the clipping page then links to that scanned page. The IIIF
listing omits issues below id ~7000 (1904–1946); `iiif.py index` walks those
id blocks to fill them in. There is no search or OCR text over IIIF: find the
issue by date, then read the page.

Fixes to how clippings are cut up (merge two slides, split one, drop a repeat)
go in `corrections.json`, which `build_archives.py` applies; fixes to the text
go in the batch file itself.

## 0. Searching the source site directly (`search_cdm.py`, now blocked)

The archive site (stevensarchives.contentdm.oclc.org) is a CONTENTdm instance.
It doesn't advertise an API on the page, but it has one — see the docstring
in `search_cdm.py` for the endpoints. Every newspaper/magazine page was OCR'd
at ingestion, so this script can search by keyword (optionally with a date
range) and pull back the exact page text and a link, instead of clicking
through the site's viewer page by page.

```sh
python search_cdm.py "al alonso" --start-date 1980 --end-date 1985
python search_cdm.py gingrich --no-fulltext   # fast: just list matching issues
```

Use this to verify/extend an existing `coaches.json` / `alumni.json` entry,
or to check something before typing it in by hand. It only covers the Stute
and Indicator collections (both catalogued 1904/1884–2000, same as the Slides
decks below) — nothing here helps for the post-2000 coaching timeline, which
was filled in from personal knowledge / outside sources instead.

It already turned up more than the existing Slides-deck pass caught in a spot
check: `coaches.json`'s Gingrich entry cites two clippings, both fall 1929
("Needs more research"); a `search_cdm.py gingrich` search found 9 mentions
from Feb 1928 through Nov 1929, including his department (Language) and that
he ran cross country at Penn before coaching it here — pushing his likely
start back a full year earlier than what's currently recorded.

## 1. Export each deck

Google Slides → **File → Download → PDF Document**, once per deck. This is
the only bulk export Slides offers, and it keeps whatever resolution the
images were pasted in at — no re-compression on the way out.

Before doing all 7: export one, zoom into an article on-screen, and confirm
the text is actually legible. If it isn't, the deck's source images were
already downsized before this point and no amount of downstream processing
fixes that — worth knowing before spending time on the rest.

Name them predictably, e.g. `deck1.pdf` … `deck7.pdf`, so "deck" + "slide" (a
PDF page number) always identifies exactly one source image later.

## 2. Extract, in batches, via claude.ai

Use the prompt in `EXTRACTION_PROMPT.md`. **Start a fresh chat per batch** —
even a second batch from the same deck — and attach that deck's PDF fresh
each time. Reusing one long chat across batches lets old context crowd out
attention on the new slides and degrades transcription quality; a clean
per-batch chat keeps every batch as careful as the first.

- **Batch size:** start with a test batch of ~10–15 slides on one deck.
  Check the output — is the transcription accurate, are illegible bits
  flagged rather than guessed, is the JSON well-formed? If it holds up,
  batches of ~20–25 slides are a reasonable default; drop back down if a
  larger batch starts skimming.
- Fill in `<START>`–`<END>`, `<DECK NAME>` in the prompt, attach the PDF,
  send.
- Copy the JSON array it returns straight back into the Claude Code
  conversation — say which deck/slide range it covers and paste it in. It
  gets saved under `batches/` and validated against the schema below.

## 3. Output schema

One JSON object per article or photo (a slide can produce zero, one, or
several). See `EXTRACTION_PROMPT.md` for the exact shape — `deck` + `slide`
is the traceability key back to a specific PDF page if the source image is
ever needed again (e.g. to re-check a transcription, or to pull the scan
itself for an eventual archives page).

## 4. Building the site's archive

`build_archives.py` turns every batch into `data/archives.json`, which feeds
`/history/archives` (timeline with search and filters), one page per clipping
(`/history/archives/<id>`), the "From the Archives" section and "In the
Stute" counts on `/history`, On this day and search:

```sh
python3 scraper/archives/build_archives.py
```

It drops photo-only entries and repeats (the same clipping in two decks: same
date and opening text, or same date and printed headline), gives each
clipping an id (`<date>-<headline slug>`), and supplies a headline where the
clipping had none: the event name, or a label such as "Cross country
editorial" (`headline_added: true`, shown in italics with a note). Run it
after adding or fixing a batch, then commit both.

Names in a clipping link to `/history` when they match a notable alumnus or
coach (full name, or surname within that person's years; titles like "Coach"
and "Prof." are ignored) or an athlete with a profile. That matching lives
in `lib/archives.ts`.

A small, hand-verified subset (a mark, date and name an article reports
clearly) could still extend the hand-maintained top-10 entries before TFRRS
coverage (~2008 on), but each needs a human to confirm it: old newspaper
reporting on exact marks is sometimes wrong.
