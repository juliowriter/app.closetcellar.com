# Closet Cellar (app.closetcellar.com)

Field app for Closet Cellar: photograph a client's closet, enter measurements, pick finishes, get a priced quote from the admin price table, generate AI renderings of that closet as a wine cellar, and send the client a link/PDF (EN/PT/ES) they can tweak and accept.

- Spec: `docs/app-spec.md` · Base images, logo, favicon: `baseimages/` (not committed; seeded into storage)
- **One server for dev and production**: https://app.closetcellar.com runs on this box. Every deploy is live; there is no staging site.

## Tech Stack
Next.js 16.4 (App Router, RSC, Server Actions, `output: standalone`), React 19.3, TypeScript, Tailwind 4, next-intl 4 (en/pt/es), MariaDB (local, DB `closetcellar`) + Drizzle (mysql2), DB-backed job queue (`src/worker`), Replicate (renderings), Rexset email (`sales@closetcellar.com`), puppeteer-core + Chromium (PDF), sharp (images), PM2 + nginx + Let's Encrypt.

## Build & Deploy
```bash
npm run typecheck && npm run lint && npm test
npm run deploy            # scripts/deploy.sh: staging build → smoke test :3981 → swap → pm2 reload closetcellar + closetcellar-worker → health check → auto rollback
set -a; . ./.env; set +a; npm run db:generate -- --name <name> && npm run db:migrate
npm run seed              # idempotent: settings, placeholder catalog, packages, library from baseimages/
npm run user:create -- --email a@b.com --name "Name" --role admin   # emails a set-password link (--print-link to print it)
nginx -t && systemctl reload nginx   # vhost source of truth: deploy/nginx.app.closetcellar.com.conf
```
- PM2: `closetcellar` (Next on 127.0.0.1:3080), `closetcellar-worker` (tsx, `--env-file=.env`, polls jobs every 2 s, up to 8 concurrent). **Never run `npm run build` in place** while PM2 runs; use `npm run deploy`.
- Pin new dependencies to exact versions at least ~2 weeks old.
- `MESSAGING_MODE=stub` logs email to `messages_log` instead of sending.

## Layout
- `src/app`: `(auth)` login/forgot/reset · `(app)` seller app (projects wizard `projects/[id]/{client,photos,measurements,package,options,quote,renders,send}`, library, notifications, account) · `(app)/admin` (catalog, packages, pricing, rendering, library, users; sellers get 404) · `q/[token]` public client quote (+ `/pdf`) · `api/f/[...key]` signed file URLs · `api/health`.
- `src/domain`: pure, unit-tested rules. `pricing.ts` (spec "Pricing engine"), `client-change.ts` (client finish swaps reprice with the **sent snapshot's** prices/settings), `prompt.ts` (render prompt template + fixed rules).
- `src/server`: db, auth (email + scrypt password, JWT cookie `cc_s` + `sessions` table), projects, quotes (lock/snapshot, client change, accept), renders (Replicate), storage (local disk `storage/`, HMAC-signed URLs), email, notify, settings (`settings` table: `pricing`, `render`).
- `src/server/actions/*`: server actions. Everything exported from a `"use server"` file is callable from the browser: never export a function that trusts a `Session`/user argument — get the session inside.
- Client-facing copy (quote page, PDF, emails, WhatsApp text) lives in `src/i18n/quote-copy.ts`, in the project's language. Seller/admin UI strings are `messages/{en,pt,es}.json` (a test checks the key sets match).

## Gotchas
- MariaDB JSON columns may come back as strings (`parseJson`, `normProject`, `normItem`); booleans are 0/1.
- Quote versions: "Lock" in the Send step snapshots prices (`quotes.snapshot`); the client link shows the latest version. Client finish changes apply at once (new version, `source=client`), notify the seller in-app and by a 15-minute email digest, and never trigger renderings.
- Rendering model `openai/gpt-image-2.6-sunburst` has no 4:5; portrait renders at 3:4 and is cropped to 4:5 with sharp. Cost per image is the admin's estimate (Replicate doesn't return one); the monthly cap uses it.
- Renders count toward the per-project max unless deleted or failed; regenerate replaces the old image.
- Catalog delete is soft (`catalog_items.deleted_at`): `listCatalog()` hides deleted items unless `includeDeleted`, which pricing/name lookups for existing projects and quotes must pass. Deleting clears the item from package defaults, not from projects.
- Library entries from a client's home require `projects.library_consent`.
- **Self-service estimates** (`/start`, `?lang=`, `?s=<users.web_code>`): nothing is saved until the contact step; `submitEstimateAction` (src/server/actions/web.ts) checks phone (libphonenumber), email (`src/server/email-check.ts`: syntax/typo/disposable rules + MX + Rexset `REXSET_CHECK_API_KEY`, cached in `email_checks`), rate limits, then creates a `source=web` project, `lockQuote`s it and queues one rendering per email per 30 days. While that rendering runs (max 2 min) the client's `/q/<token>` shows `EstimateProgress` (polls `/q/<token>/status`) instead of the quote; `?print=1` always shows the quote. Doors carry `attrs.doorHeightIn` (80/96): `matchDoor` swaps to the same door's version for the project's door height (/start, seller Measurements and Package steps); a mismatch warns `door_height_mismatch`. `/start` package cards show "Starting at" per size (`webFromPrice`: cheapest wood/door/rack, no thermometer; only these totals reach the browser). Web quotes have no Accept/finish swaps (also enforced server-side), only "Request a measurement visit". Lead owner: seller code, else Admin → Settings → Web estimates, else first admin.
- **Affiliates** (Admin → Affiliates; `src/server/affiliates.ts`, rules in `src/domain/affiliate.ts`): `/start?a=<3-char code>` attaches the web estimate to an active affiliate (`projects.affiliate_id`); the code is remembered 90 days in the `cc_aff` cookie and the first affiliate seen wins. Admins can set or change it on a project's Client step. Commission is % of the final quote total (accepted version, else latest) or a fixed amount per package; `syncCommission` (called on status changes) fixes it at Deposit paid/Scheduled/Installed and clears it if the project goes back before it is marked paid. Affiliates get emails (new referral, commission earned) in their language and a private status page `/r/<public_uid>` (first name + last initial, date, stage, commission only; copy in `AFFILIATE_COPY`).
- **Estimate terms** live in `src/i18n/quote-copy.ts` (`terms()`, `ESTIMATE_TERMS_VERSION`): bump the version when the wording changes; it is stored in `projects.estimate_ack` and on acceptance events.
- **Cellar types** (`CELLAR_TYPES`: small, regular, wide, ultrawide) are always picked; they set the doors (`doorSetup`: wide = door + fixed side panel priced from the door's `sidePanelPrice`, ultra-wide = 2 doors) and the rack walls (`rackLayoutFor`: small right+back, regular both sides, wide/ultra-wide all walls). Standard footprints live in `pricing.cellarTypes` (Admin → Pricing) and set `measurements.estimated`. Height is never entered: the door is 80 or 96 in (`DOOR_HEIGHTS`) and `heightIn = doorHeightIn + pricing.ceilingAboveDoorIn` (default 20), set by `typeMeasurements`. `/start` asks only the type and door height.
- **Renders are sets** (same `batch_id`): the door-closed image, then, if Admin → Rendering says so for that quote type (`render.sellerImages` / `render.webImages`: `pair` | `closed`; public defaults to closed only), the door-open image. The open row waits (`params.afterRenderingId`) and is released by the worker when the closed image is done; it gets `[unlabeled closed image (params.sourceKey), door-open reference]` and `buildOpenPrompt`, so both show the same scene (`sweepWaitingRenders` is the safety net). `render.maxPerProject` counts sets. Closed-image inputs in this order: client door photo (if any; closed, else open), the type's door-closed reference photo (library images tagged template + size + doorState; seeded from `baseimages/` by `scripts/reference-data.ts`), the cooling unit photo (tag `role: "cooling"`, Climate only), the style reference. `imagePositions()` keeps the prompt's "image N" in sync. No client photo → the AI creates surroundings for the room. References are hidden from the seller style library.
- Lighting is LED strips only; `selections.lightColor` (warm/neutral/daylight) changes only the rendering.
- Seeded catalog items are flagged `placeholder` (admin overview warns until reviewed). No sales tax in v1 (`tax` is a no-op step in the engine).
- `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` in `.env` must stay fixed: it keeps server action IDs (and bound args) the same across builds, so pages opened before a deploy still work. `src/app/error.tsx` shows "The app was just updated — Reload" if one still fails.
- `LINK_SECRET` and `SESSION_SECRET` are required (32+ chars, `src/server/secrets.ts`); there is no fallback. Never send secrets from `.env` anywhere. `.env`, `storage/`, `baseimages/` are git-ignored.
