# Closet Cellar

Field app for [Closet Cellar](https://closetcellar.com), which turns closets into wine cellars.

A seller visits the client, photographs the closet, enters the size and picks finishes. The app prices the job from an admin-managed price table, generates AI renderings of that closet as a finished cellar, and sends the client a quote link and PDF in English, Portuguese or Spanish.

> **Source-available, not open source.** You may read and study this code. You may not use it commercially, change it or redistribute it. See [License](#license).

## Features

- **Seller app.** A step-by-step project wizard: client, photos, measurements, package, options, quote, renderings, send. Built for a phone or tablet in the client's home.
- **Pricing engine.** Line items come from the admin catalog: wood cladding, racks fitted per wall, door(s), display, lighting, cooling unit sized to the cellar's volume, insulation and add-ons. Then markup, rounding, package minimums and discounts. Every sent quote keeps a snapshot of the prices it used.
- **AI renderings.** The client's door photo and the chosen finishes produce a door-closed image of the finished cellar (Replicate). A door-open image can then be generated from it, showing the same scene.
- **Client quote.** A link and a PDF where the client can swap finishes and see the new price at once, then accept. Shows financing options and the estimate terms.
- **Self-service estimates** (`/start`). The public picks a room, cellar size, door height and package. They get an instant estimate with a rendering, plus a progress screen while the image is made. Includes contact checks and rate limits.
- **Affiliates.** Referral links (`/start?a=<code>`) remembered for 90 days. Commissions are a percentage of the total or a fixed amount per package, earned at deposit. Admin tracks them, and each affiliate has a private status page.
- **Admin.** Catalog, packages, pricing settings, rendering settings and monthly budget, reference image library, users and affiliates.
- **Three languages** throughout: English, Portuguese and Spanish.

## Tech stack

| Area | Tools |
|---|---|
| App | Next.js 16 (App Router, Server Components, Server Actions), React 19, TypeScript, Tailwind CSS 4, next-intl 4 |
| Data | MariaDB with Drizzle ORM; a database-backed job queue (`src/worker`) |
| Images | Replicate (renderings), sharp (resizing, cropping, labels) |
| Documents and email | puppeteer-core with Chromium (quote PDFs), Rexset (email) |
| Hosting | PM2, nginx, Let's Encrypt |
| Tests | Vitest |

## Project layout

```
src/
  app/            Routes: (auth) sign-in, (app) seller app and admin, q/[token] client quote,
                  start/ self-service estimate, r/[uid] affiliate status page, api/
  domain/         Pure, unit-tested business rules: pricing, render prompts, web estimates, affiliates
  server/         Database, auth, quotes, renderings, storage, email, settings
  server/actions/ Server actions (each checks the session itself)
  components/     UI components
  i18n/           Client-facing copy (quote, PDF, emails) in EN/PT/ES
  worker/         Background job runner (renderings, email digests)
messages/         Seller and admin UI strings (en, pt, es)
drizzle/          SQL migrations
scripts/          Seed, user creation, deploy
tests/            Vitest tests
docs/app-spec.md  Product spec
```

## Running it locally

You need Node.js 22+, MariaDB and Chromium (for PDFs). A Replicate API token is needed for renderings, and a Rexset key for email. Without a Rexset key, set `MESSAGING_MODE=stub`: emails are then only logged.

```bash
npm ci
cp .env.example .env    # fill in the values: database, secrets, API keys
# LINK_SECRET and SESSION_SECRET must be at least 32 characters, e.g. `openssl rand -hex 32`

set -a; . ./.env; set +a
npm run db:migrate      # create the tables
npm run seed            # settings, a placeholder catalog and packages
npm run user:create -- --email you@example.com --name "Your Name" --role admin --print-link

npm run dev             # app on http://127.0.0.1:3080
npm run worker          # job queue (renderings, emails), in a second terminal
```

The seed catalog is placeholder data: review the prices in Admin → Catalog before using it. Base images (logo, reference photos) are not in this repository.

## Checks

```bash
npm run typecheck && npm run lint && npm test
```

To change the schema, edit `src/server/db/schema.ts`, then:

```bash
npm run db:generate -- --name <change> && npm run db:migrate
```

## Deployment

`npm run deploy` (`scripts/deploy.sh`):
1. builds into a staging folder
2. smoke-tests it on a spare port
3. swaps it in and reloads the PM2 processes (`ecosystem.config.js`)
4. checks `/api/health`, and rolls back if that fails

The nginx config is in `deploy/`.

## License

Copyright (c) 2026 Closet Cellar. Licensed under the [PolyForm Strict License 1.0.0](LICENSE).

You may use the software only for noncommercial purposes, such as personal study, research or a hobby. You may not distribute it, change it or build new works on it. Any other use, including commercial use, needs written permission from Closet Cellar.
