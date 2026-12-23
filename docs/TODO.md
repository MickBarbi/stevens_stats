# TODO — owner tasks (settings only the repo/site owner can change)

These can't be done from code or from a Claude session (GitHub blocks
repo-settings writes through its proxy; Vercel settings need the dashboard).

- [x] **GitHub → repo "About" → Description.** Done.
- [ ] **GitHub → repo "About" → Website:** change `https://stevens-stats.vercel.app`
      to `https://stevens-stats.com`.
- [ ] **GitHub → repo "About" → Topics:** remove `prisma`, `sql-server`,
      `full-stack`; add `track-and-field`, `tfrrs`, `web-scraping`,
      `static-site`, `github-actions`, `pwa`.
- [x] **Vercel → Project → Settings → Domains:** `stevens-stats.com` is the
      primary domain and `www` redirects to it. Done.
- [ ] **Vercel deploy hook, so the Top 10 default follows the calendar.**
      `/records` opens on the season's board as of the last build
      (`lib/recordsDefault.mjs`), and the site only rebuilds when a data
      refresh commits something. In a quiet stretch (early August, with no
      new results for weeks) it would keep opening on outdoor instead of
      cross country. Fix: Vercel → Project → Settings → Git → Deploy Hooks,
      create one for `master`, save its URL as a GitHub secret
      (`VERCEL_DEPLOY_HOOK`), then ask Claude for a small workflow that
      calls it on the 1st of each month and on Mar 18.
- [ ] **GitHub → Actions: clear out old workflows.** The sidebar still lists
      five temporary ones whose files are gone (`update-data-dryrun.yml`,
      Weather backfill, XC backfill, XC recon, XC meets re-fetch). Open each,
      "…" → Delete all workflow runs, and it drops off the list.
