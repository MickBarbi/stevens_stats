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
