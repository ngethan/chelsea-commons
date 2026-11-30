# Chelsea Commons

The public site for Chelsea Commons (events, writing, the fall cities) and
the private admin behind it at `/admin`. TanStack Start on Vercel, Drizzle on
Neon, pnpm.

```sh
pnpm install
pnpm dev          # http://localhost:3000
pnpm test         # unit tests; pnpm test:db needs TEST_DATABASE_URL
pnpm typecheck
pnpm check        # biome: format, lint, imports
```

`pnpm build` first runs `scripts/sync-luma-events.mjs` and
`scripts/sync-event-galleries.mjs`, which call Luma and write
`src/data/*.generated.json`, then prerenders the public pages. Migrations
are never run by a build: `pnpm db:generate`, then `pnpm db:migrate` by hand.

Read before changing things: `AGENTS.md` (conventions and the environment
variables), `PRODUCT.md` (who the site is for), `DESIGN.md` (the public
site's design system) and `DESIGN-ADMIN.md` (the admin's).
