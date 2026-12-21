# Shortcut

Book a barber in Cairo in seconds. Shortcut is a marketplace where **barbershops are the vendors**: clients find a shop, see real availability and book; shops run their calendar, staff, services and walk-ins; the platform approves shops and bills them a flat monthly fee after three free months. Arabic and English, right to left included.

- **Website** (`apps/web`, Next.js): explore and book, client account, shop dashboard, platform admin, and the REST API the app uses.
- **Mobile app** (`apps/mobile`, Expo): explore, book, manage bookings, saved shops, and a shop mode for staff.
- **Plan**: [`docs/PLAN.md`](docs/PLAN.md) (product plan, launch decisions, implementation decisions in section 13).

## Run it locally

You need Node 22, pnpm 10 and Postgres 16 (with the `btree_gist` and `pgcrypto` extensions, which ship with Postgres).

```bash
pnpm install
cp .env.example .env          # then check DATABASE_URL
createdb shortcut && createdb shortcut_test   # or create them in psql
pnpm db:reset                 # migrate + load the Cairo demo data
pnpm dev                      # http://localhost:3000
```

The worker that sends texts and pushes runs separately: `pnpm notifications:run --watch`. Without Twilio settings, texts are printed to the console.

Mobile app (in another terminal):

```bash
cd apps/mobile
cp .env.example .env          # EXPO_PUBLIC_API_URL=http://<your computer's LAN IP>:3000 for a phone
pnpm start                    # Expo Go, or press w for the web build
```

### Demo accounts

Sign in with the phone number; in development the 6-digit code shows on screen. The demo numbers are fictional US 555 numbers (Egypt has no reserved fictional range), so type them with the **+1**.

| Who | Phone | What to try |
|---|---|---|
| Client, Mostafa Adel | `+1 555 000 0100` | Explore, book, cancel, reschedule, review |
| Shop owner, Hesham Nabil | `+1 555 000 0001` | Dashboard for Zamalek Barber House and Korba Classic Cuts |
| Shop owner, Dina Fawzy | `+1 555 000 0002` | Fade Lab Maadi: bookings need approval |
| Barber, Karim Saad | `+1 555 000 0010` | Works at Zamalek and Fade Lab with one calendar; each shop sees the other's bookings only as "busy" |
| Owner of a pending shop | `+1 555 000 0003` | Crown & Clipper, waiting for approval |
| Platform admin | `+1 555 000 0000` | `/admin`: approve shops, record monthly fees |

## Checks

```bash
pnpm typecheck                # every package
pnpm test                     # slot engine, billing, i18n + server tests against shortcut_test
pnpm build && pnpm test:e2e   # browser tests against the built app and the demo data
```

CI (`.github/workflows/ci.yml`) runs all of these against a Postgres service.

## How it fits together

```
apps/web       Next.js 16: pages, server actions, /api/v1 (REST for the app), server services in src/server
apps/mobile    Expo SDK 58 + expo-router, talks to /api/v1 with a bearer token
packages/core  Pure TypeScript: slot engine, booking rules, policies, billing, Zod schemas, Arabic/English
packages/db    SQL migrations, migration runner, demo seed
```

Things worth knowing:

- **No double bookings, enforced by the database.** Two exclusion constraints: one per barber profile and one per person, so a barber who works at two shops can't be booked twice at the same time. Availability subtracts a person's bookings at every shop.
- **Shops never see each other's data.** Every shop read and write passes `requireShopAccess`; barbers see only their own schedule. Another shop's booking shows up only as a busy time range.
- **Times are shop-local.** Stored in UTC, computed in the shop's time zone (Africa/Cairo), DST-safe.
- **Texts are an outbox.** Confirmations and reminders (24 h and 2 h before) are written in the same transaction as the booking and sent by the worker, in each person's language.
- **Languages.** English source text is the key (`t('Book now')`); Arabic lives in `packages/core/src/i18n/ar/`. Choice order: saved choice, then the browser or device language, then Arabic.

## Configuration

See `.env.example`. The main settings:

| Variable | Purpose |
|---|---|
| `DATABASE_URL`, `TEST_DATABASE_URL` | Postgres for the app and for tests |
| `SESSION_SECRET` | At least 32 characters in production |
| `APP_URL` | Used in texts and links |
| `DEFAULT_COUNTRY_CODE` | `20` (Egypt) for numbers typed without `+` |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Real texts; without them texts go to the console |
| `SHOW_DEV_CODES` | `true` shows sign-in codes on screen in a production build (demos only) |
| `PLATFORM_ADMIN_PHONES` | Comma-separated phones that become platform admins at sign-in |
| `SHOP_MONTHLY_FEE`, `PLATFORM_CURRENCY` | Monthly fee after the free months (500 EGP is a placeholder) |
| `CRON_SECRET` | Bearer token for `/api/v1/cron/notifications` if you trigger the worker by cron |

## Not built yet

- Online payments and deposits (an Egyptian gateway: Paymob, Kashier or Geidea) and automatic shop billing
- A live walk-in queue, waitlist, email receipts
- App store builds (EAS) and production SMS/push credentials
