# Overnight audit: 2026-12-23

The overnight pass you asked for, done between 06:11 and 06:55 UTC (before
2 AM Eastern). Everything is on the side branch
`claude/places-honors-179766209810416`, one commit per theme, so any piece
can be reverted on its own (`git revert <hash>`). Nothing went to `master`.

I didn't finish the whole site in the time. Covered: the Next.js app
(`app/`, `components/`, `lib/`), accessibility (automated, plus a manual
pass), internal links, styling consistency, and repeated code. **Not
covered:** the Python scraper (`scraper/`), the GitHub Actions workflows,
and hands-on keyboard and screen-reader testing (see the end).

Every change passed `npx tsc --noEmit` and `npm run lint`. A full
`next build` (all 3,747 pages) passed twice: after the first four commits,
and again after the last code commit (`d252ea5`). I finished at 06:29 UTC,
well before the cutoff.

---

## 1. What I changed (commit by commit)

### `bd4bf0c` One helper for an athlete's shown name, one for dates
- **`profileName()` / `firstName()` in `lib/athlete.ts`.** The shown name
  ("Izzy Gabay": nickname if they have one, else first name, then last
  name) was built **30 times in 23 files**. Some used `??` and some `||`.
  The output is the same today, because nicknames are always either null or
  a real name. `||` is the safer one if a blank nickname ever appears. All
  30 now call the helper. XcMeet's local name map is renamed `nameById` so
  it doesn't clash.
- **`lib/dates.ts`: `formatDay(iso, parts)`** with named formats: `DAY`
  "Nov 14, 2026", `DAY_LONG` "November 14, 2026", `DAY_FULL` "Saturday,
  November 14, 2026", `WEEKDAY_DAY` "Sat, Nov 14", `MONTH_YEAR` "Nov 2026".
  It replaces **11 copies** of the same `new Date(iso + "T00:00:00")
  .toLocaleDateString(...)` code.
  - **This also fixes a real problem.** Seven of those copies passed
    `undefined` as the locale, so the browser used the visitor's own date
    style. A visitor whose browser isn't set to US English saw dates like
    "14 Nov 2026" after the page loaded, while the prerendered HTML said
    "Nov 14, 2026". That produces a flash of changed text and a React
    hydration warning. Everything is US English now, like the rest of the
    site, so US visitors see no difference.

### `1206063` Shared toggle and accent folding; accessibility fixes from axe
- **`components/ui/Segmented.tsx`.** The pressed-button toggle row
  (`.segmented`) was written out **3 times**: Events, Progression, and
  Compare's Track / XC / All. It's one component now.
- **`stripAccents()` in `lib/search.ts`.** Four search boxes each stripped
  accents their own way: the command palette, Compare's athlete picker, the
  archives search, and their fold helpers. They share one helper now. The
  archives search used a slightly different normalization (NFD) than the
  others (NFKD), so it now also folds things like ligatures. It's a
  negligible difference, but worth noting.
- **`app/compare/sides.ts`.** Compare's red/blue/green athlete colors were
  defined in both the page and the chart; there's one copy now.
- **Accessibility fixes** from an axe-core scan (details in section 2):
  - The navbar's `<nav>` is labeled "Main", and the previous/next links on
    a profile are labeled "Other athletes". Two unnamed navigation
    landmarks on one page sound identical to screen-reader users.
  - **`/athlete` now has a visible "Athletes" page title** (an h1), like
    every other index page. It had no h1. **This is a visible change.**
  - Compare's head-to-head card went from the page's h1 straight to h3. Its
    headings (Head to head, All three, Personal bests) are h2 now and look
    the same.
- Compare's search/share description now says "two or three … track &
  field and cross country athletes", and mentions the head to head.

### `ee454a8` One `plural()` helper
- "1 race / 3 races" was handled by **6 local `plural()` functions**
  (ResultsLog, XcLog, the Meets list, Compare, WeekendRecap, feeds) plus
  **5 inline `=== 1 ? "" : "s"` checks** (search index, records strip).
  They all use `plural(n, one, many?)` in `lib/format.ts` now, with
  identical output.

### `55a7cab` Input labels, one jump-bar style, consistent corners
- **Input labels.** The athlete picker's search box and Compare's athlete
  boxes had only placeholder text as their label. They now have a proper
  `aria-label` ("Search athletes", "First athlete", and so on), which
  screen readers keep once you start typing.
- **`jump-bar` style in `globals.css`.** The sticky jump bar (Events and
  History) was the same long class string in two files, including the
  navbar's hardcoded 87px height. It's one utility now. I checked the
  computed styles on a phone and on a desktop, and they're identical.
- **Corners.** Three controls used `rounded-lg` where every other button
  and input uses `rounded-md`: History's archives button, the Random
  clipping button, and the archives search box. They're `rounded-md` now,
  so their corners are 2px smaller. **Visible but subtle.**

### `21cde01` One reduced-motion scroll helper
- Events, History and `JumpLink` each checked `prefers-reduced-motion` and
  scrolled the same way. That's `scrollToEl()` in `lib/scroll.ts` now.

### `d252ea5` One outline-button style, one small-caps label style
- **`btn-outline` style.** Share and Compare's Add athlete / Swap sit side
  by side but were styled differently, so **Share was visibly shorter than
  the buttons next to it** (you can see it in yesterday's Compare
  screenshots). All three use Share's style now: the same height, and a
  light fill on hover.
- **`label-caps` style.** The small uppercase label (Meets' sport headings,
  Compare's head-to-head headings, the navbar menu's group names) was the
  same five classes in seven places.

---

## 2. What I found

### Accessibility
- **Automated scan (axe-core 4)** of 15 pages: home, roster, events,
  progression, meets list, a track meet, an XC meet, two profiles, Compare
  with 3 athletes, top 10, XC records, history, archives, and `/athlete`.
  - Desktop, light and dark themes: **3 issues** (landmark names, Compare
    heading order, `/athlete` missing an h1). All fixed.
  - **No color-contrast failures in either theme**, which is good given
    how much red, blue and green the site uses.
  - Phone size, after the fixes: **0 violations on all 15 pages.**
- **Manual checks:**
  - Every image has alt text.
  - Every link that opens a new tab has `rel`.
  - No clickable `<div>` or `<span>` anywhere; everything clickable is a
    real button or link.
  - Every `<select>` is labeled.
  - Keyboard focus rings are visible (`:focus-visible`), including a
    variant for the red navbar.
  - Smooth scrolling turns off when the visitor asks for reduced motion.
  - Every input that hides its outline gets a visible border on focus
    instead.
- Not checked: open menus and popups (the command palette, the athlete
  menu, the combobox lists). Axe can only scan what's on screen.
- **Keyboard-only run (06:29):** the command palette works end to end
  with the keyboard (Ctrl+K, type, Enter opens the athlete). On Compare,
  all 13 tab stops before the first athlete box show a visible focus
  ring, and an athlete can be picked with the arrow keys and Enter. After
  picking, Tab goes to the clear button, then the athlete's name link,
  then the next box, which is a sensible order. The navbar takes about a
  dozen stops before the first box, but the site already has a "Skip to
  content" link as the first stop (`app/layout.tsx`), so keyboard users
  can jump past it.

### Links and features
- **Every internal link on every built page resolves**: 88,283 links
  across 3,745 pages, with no dead ones. The only links without a built
  page are `/compare` (it's rendered on request, by design) and `/records`
  (a redirect in `next.config.mjs` to `/records/indoor/men`).
  - **Worth deciding:** that redirect always lands on indoor men, even in
    cross country season. The command palette already has a season-aware
    default (`RECORDS_DEFAULT`); the redirect could follow it.
- **News post dates would show the wrong day.** `app/page.tsx:66` and
  `app/home/[post_id]/page.tsx:62` do
  `new Date(post.created_on).toLocaleDateString()`. A date-only string is
  read as UTC midnight, so in US time zones it shows **the day before**.
  It also uses the browser's own locale. `data/blog_posts.json` is empty
  today, so nothing is visibly wrong. **Not changed**, because I couldn't
  test it without posts. The fix is `formatDay(post.created_on, DAY)` if
  `created_on` is a plain date.
- **Compare's share image** (`/api/og/compare`) shows only the first two
  athletes when a third is picked. The page title names all three. That
  was a known choice; mentioning it so you can decide.
- **Search:** track meets don't answer to "MAC" (only XC championships
  do), so "mac indoor" finds only the 2026 meet; the older ones are named
  "Middle Atlantic Conference …". I offered this yesterday but didn't
  change it.

### Efficiency
- The data is small (15,706 track results, 2,339 XC results). A few
  per-page functions scan every result without an index (for example
  `xcResultsForAthlete` and the results log's `performances.filter`). At
  this size they cost milliseconds per page at build time and nothing for
  visitors, so **I left them alone**. Adding indexes would add code
  without a measurable gain.
- The compare data is 5.3 MB in total across about 560 files, roughly
  10 KB per athlete. A visitor loads only the two or three athletes they
  pick. That's fine.
- The search index now reads each athlete's compare data for the
  headline. It's built once and cached, so there's no repeated work.

### Styling consistency
- **No hardcoded colors** in components. Everything uses the design
  tokens. The share images are the exception, which is expected.
- **Corner radii:** fixed the three outliers (see above). The rest follow
  one pattern: `rounded-card` for cards, `rounded-md` for controls,
  `rounded-full` for dots and pills.
- **Remaining small inconsistencies, not changed** because each is a
  judgment call:
  - The small uppercase labels come in four similar variants (text-xs vs
    text-sm, font-semibold vs font-bold, muted vs subtle). I merged only
    the identical ones.
  - The results log and XC log tables use `rounded-lg`, while the other
    tables use `rounded-card`.
  - Two text sizes are arbitrary values (`text-[1.02rem]`,
    `text-[1.05rem]`) rather than the type scale.

### Docs (part of the Phase 6 docs pass, not done tonight)
- The README still says Compare is "two athletes head to head"
  (README.md:34, 93, 178). The screenshot caption is also out of date.
- Phase 6 should mention the new pieces: `lib/dates.ts`, `lib/scroll.ts`,
  `components/ui/Segmented.tsx`, and the `btn-outline`, `label-caps` and
  `jump-bar` styles. I documented each one in its own file.

---

## 3. Not done, and why
- **The Python scraper and the workflows.** There was no time, and they're
  the riskiest place to change things without you watching a refresh run.
- **Hands-on keyboard and screen-reader testing.** Automated checks catch
  about a third to a half of real accessibility problems. A 10-minute
  check on a phone with VoiceOver, and a tab-through of Compare and the
  command palette, would cover the rest.
- **Merging every similar class string.** Most of the repeats are short
  layout combinations (`flex items-baseline gap-2`). Turning those into
  named styles would make the code harder to read, not easier.

## 4. How to undo
Each commit above is self-contained. `git revert <hash>` on the side
branch undoes one theme; the others don't depend on it, except that
`label-caps` and `btn-outline` sit in the same commit.

## 5. Follow-ups after review
- `/records` now opens on the season's board, men in odd months and women
  in even ones (`lib/recordsDefault.mjs`, commit `841e213`).
- Search treats "MAC" and "Middle Atlantic Conference" as the same name,
  and its scorer stops early (same commit).
- README updated for cross country and the three-athlete Compare, with new
  screenshots.
- Compare's share image is unchanged, pending the share-card review.
