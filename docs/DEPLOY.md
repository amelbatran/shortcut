# Deploying to DigitalOcean App Platform

One app, three parts, defined in [`.do/app.yaml`](../.do/app.yaml):

| Part | What it is | Size |
|---|---|---|
| `web` | The Next.js site and API, plus the background worker (texts, reminders, releasing unpaid payment holds) in the same container | 1 vCPU / 1 GB |
| `migrate` | A pre-deploy job: applies new database migrations before each version goes live; loads the demo shops once when `SEED_DEMO=true` | runs for seconds |
| `db` | Postgres 16 (dev database) | — |

It deploys from the GitHub branch on every push. Region: Frankfurt (closest to Cairo).

## First deploy

1. In DigitalOcean, connect GitHub (Apps → Create App → GitHub) and give it access to `amelbatran/shortcut`.
2. `doctl apps create --spec .do/app.yaml`, or Apps → Create App → pick the repo, then paste the spec under Settings → App Spec.
3. Set the encrypted variables on `web`: `SESSION_SECRET` and `PAYMENTS_ENCRYPTION_KEY` (each 32+ random characters, e.g. `openssl rand -hex 32`). Never change `PAYMENTS_ENCRYPTION_KEY` once gateway keys are saved.
4. Open the app's URL. Sign in as the demo admin `+15550000000` (codes are shown on screen while `SHOW_DEV_CODES=true`).

## Before real clients

- Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` and remove `SHOW_DEV_CODES`.
- Put your own phone in `PLATFORM_ADMIN_PHONES`; set `SEED_DEMO=false` on the `migrate` job (and clear the demo shops).
- Move to a production database (managed cluster with backups), add your domain under Settings → Domains (then `APP_URL` follows it).
- Enter gateway keys at Admin → Payments; for Paymob paste the callback URL shown there into the Paymob dashboard.

## Local check of the image

```
docker build -t shortcut-web .
docker run --rm -e DATABASE_URL=… -e SEED_DEMO=true shortcut-web /app/deploy/release.sh
docker run -p 8080:8080 -e DATABASE_URL=… -e SESSION_SECRET=… -e APP_URL=http://localhost:8080 shortcut-web
```
