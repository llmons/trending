# trending

A daily-updated static site of rankings across tech-stack domains, rebuilt from live data every day:

- **Programming languages** — the lead ranking is a weighted composite (weights 1×/2×/4×) of new public GitHub repositories created within a rolling one-year window; a second view ranks the same counts one star threshold at a time across three inclusive tiers: **≥2 stars**, **≥20 stars**, **≥100 stars** (below 2 stars is deliberately out of scope).
- **Go frameworks** — a new section live at `/go/`: Go web & RPC frameworks ranked by their pkg.go.dev imported-by counts.
- **JS frameworks** — a section live at `/js/`: JS/TS full-stack meta-frameworks ranked by npm downloads over the registry's trailing 30 days.

## How it works

Every build is a fresh measurement:

1. `astro build` computes the window — _today minus 365 days → today_ (UTC), never hardcoded.
2. It queries the public GitHub search API once per language per star tier: 38 mainstream languages × 3 tiers = **114 requests**, paced at exactly the rate limit of the current mode — the dedicated 30 requests/minute with the CI's auto-injected `GITHUB_TOKEN` (~4.5 minutes), or the shared unauthenticated pool of 10 requests/minute (~12 minutes).
3. It fetches each curated Go framework's pkg.go.dev v1 imported-by total (9 frameworks, keyless, 1s pacing) and each curated JS framework's npm downloads for the trailing 30 days (5 frameworks, keyless, 1s pacing) — giving 114 GitHub + ~9 pkg.go.dev + 5 npm requests per build.
4. The counts are baked into fully static pages — no client-side data fetching, no committed data files.

Forks and mirrors are excluded from every query. The language catalog is hand-curated to common, mainstream languages only (see `src/lib/languages.ts`); niche and esoteric languages are intentionally out of scope. Rate-limit responses trigger retries with exponential backoff and whole-pipeline recovery rounds.

## Getting started

Requires Node.js ≥ 22.23.4 and pnpm.

```bash
pnpm install
pnpm build      # fetches live data (~12 min unauthenticated) and builds the site
pnpm preview    # serves the built site locally
```

`pnpm dev` also works, but re-fetches data once per dev-server session, so the first page request is slow.

For a fast local look, `pnpm build:mock` / `pnpm dev:mock` replace only the GitHub counts with a synthetic fixture (seconds instead of ~12 minutes). pkg.go.dev and npm counts stay live (so `/go/` and `/js/` need network), and the output is marked `Sample data` with `noindex` — never deploy it.

Other checks:

```bash
pnpm typecheck
pnpm lint
pnpm format
```

## Deployment

`.github/workflows/deploy.yml` rebuilds and deploys to Cloudflare Workers (Static Assets) every day at 00:37 UTC, on pushes to `main`, and via manual dispatch. The build step passes the auto-injected `GITHUB_TOKEN` so the fetch runs at the authenticated 30 requests/minute limit; the final step runs `wrangler deploy`, which uploads `dist/` as a static-assets Worker configured by `wrangler.jsonc` (name, 404 handling, and the `trending.llmons.icu` custom-domain route).

CI requires two repository secrets: `CLOUDFLARE_API_TOKEN` (Account: Workers Scripts: Edit; Zone `llmons.icu`: Workers Routes: Edit + DNS: Edit) and `CLOUDFLARE_ACCOUNT_ID`. The site defaults to `https://trending.llmons.icu` at base `/` in `astro.config.mjs`; `ASTRO_BASE` / `ASTRO_SITE` remain available as overrides.

If the fetch fails, the build fails too — the previously deployed Worker version simply stays online until the next successful build.

The old GitHub Pages address is served by a one-off redirect: `redirect/` holds the forwarding pages and `.github/workflows/redirect.yml` publishes them once via manual dispatch.

## Structure

```
src/lib/data.ts         build-time GitHub fetch pipeline (one run per build, shared by all pages)
src/lib/github.ts       throttled GitHub search client (10 req/min pacing, retries)
src/lib/window.ts       rolling one-year window computation
src/lib/languages.ts    the curated mainstream language catalog
src/lib/pkgsite.ts      pkg.go.dev imported-by pipeline (Go frameworks)
src/lib/frameworks.ts   the curated Go framework catalog
src/lib/npm.ts          npm downloads pipeline (JS frameworks)
src/lib/js-frameworks.ts  the curated JS full-stack framework catalog
src/pages/              index, go, js, methodology, 404
src/components/         UI — Astro components, Svelte islands for interactive parts, Tailwind v4
```

## License

[MIT](LICENSE)
