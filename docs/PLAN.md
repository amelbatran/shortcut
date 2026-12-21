# Shortcut: Product & Technical Plan

> Status: **Draft v0.3**: multi-vendor marketplace where **shops** are the vendors. Launch decisions settled on 16 Dec 2026 (see 1.1).
> The questions still open are at the bottom.

## 1. Vision

Shortcut is a **multi-vendor marketplace for barbershops**: a mobile app and website where clients **find a shop, see real availability, and book in under 30 seconds**. Each shop is a vendor on the platform with its own storefront, staff, services, prices, policies and payouts. For shops, it replaces the paper book, Instagram DMs and missed calls with one calendar, automatic reminders and fewer no-shows.

### Marketplace model
- **Vendors are shops, not individual barbers.** Only a shop can sign up and sell on Shortcut. Barbers are staff members inside a shop and do not have their own storefront, pricing or payouts.
- Clients get one account and can book at any shop on the platform.
- The platform onboards and approves shops and charges each shop a monthly fee. Online payments and payouts to each shop come after launch.

### 1.1 Launch decisions (16 Dec 2026)

| # | Question | Decision |
|---|---|---|
| 1 | Launch market | **Cairo, Egypt first.** Arabic and English from day one, with right-to-left layouts. Prices in EGP, shop time zone Africa/Cairo by default. |
| 2 | How shops pay | **Free for the first 3 months, then one flat monthly fee per shop.** No per-booking commission at launch, since clients pay cash at the shop and a per-booking fee would be hard to collect. |
| 3 | Shop approval | **A platform admin approves each shop by hand** at launch. Move to self-serve sign-up with checks afterwards once sign-ups are steady. |
| 4 | Online payments | **Not in the MVP: clients pay at the shop.** Deposits and prepay come later through an Egyptian payment gateway (Paymob, Kashier or Geidea). Stripe is not an option, since it doesn't serve Egyptian businesses. |
| 5 | One app or two | **One mobile app with a shop mode for staff**, plus the web dashboard for owners and managers. |
| 6 | Barbers at 2+ shops | **Yes.** One person can work at several shops, with **one shared calendar** so they can never be booked twice at the same time. A shop sees only a "busy" block for another shop's bookings, never the client or service. |
| 7 | Walk-ins | **Shops add walk-ins to the calendar at launch.** A live queue / wait-time screen comes later. |
| 9 | Name | **"Shortcut" is final.** |

### Who uses it

| Persona | Needs |
|---|---|
| **Client** | Find a nearby or favourite barber, see prices and open slots, book, reschedule or cancel easily, get reminders. |
| **Shop owner** (the vendor) | Sign up the shop, set up the storefront, services and prices, add staff, set policies, receive payouts, see bookings and revenue across staff. Can own more than one location. |
| **Shop manager** | Day-to-day running: manage staff schedules, the calendar, walk-ins and client issues. No access to payouts or billing. |
| **Barber** (staff of a shop) | See and manage their own schedule, block time off, mark bookings complete or no-show. Cannot change shop prices or settings. |
| **Platform admin (us)** | Approve and verify shops, set plans and monthly fees, handle support, disputes and refunds, moderate reviews. |

## 2. Scope

### MVP (v1): "book a cut"

**Client side**
- Browse or search **shops** (by name, location, service, price or rating, with a map/list view)
- Shop storefront page, with its barbers listed inside it: photos, services, prices, durations, reviews, address and hours
- Pick a service, then a barber (or "any available"), then a time slot, then confirm
- Account via phone number (SMS OTP) or email; guest booking with a phone number
- Arabic and English, with right-to-left layouts for Arabic
- Payment at the shop (cash or the shop's own card machine); no online payment in the MVP
- My bookings: upcoming and past, reschedule, cancel (within the shop's policy)
- Reminders: confirmation, plus reminders 24h and 2h before (push and/or SMS)

**Vendor (shop) side**
- Shop signup and **vendor verification** (business details, address, owner ID), then approval by a platform admin before going live
- Storefront: profile, photos, address, hours, services (name, price, duration, buffer)
- Staff management: invite barbers and managers by phone or email, assign roles and which services each barber does
- Weekly working hours per barber, breaks, time off, one-off overrides
- A barber who also works at another shop shows as "busy" during their bookings there
- Calendar (day/week) with bookings; add walk-ins and manual bookings
- Booking notifications; accept automatically (default) or approve manually
- Cancellation policy settings

**Platform**
- Booking engine with correct slot generation and no double-booking
- Time-zone-safe scheduling
- Basic admin panel: vendor approval queue (manual approval at launch), shop list, suspend/unsuspend, booking lookup
- Shop billing basics: 3-month free period per shop, then a flat monthly fee (invoiced and marked paid by an admin at first)
- Strict tenant isolation: one shop can never see another shop's clients, bookings or revenue

### v1.1 and later (not in MVP)
- Online payments: deposits, prepay, no-show fees through an Egyptian gateway (Paymob, Kashier or Geidea), with each shop's money going to that shop. Check which gateway can split payments per shop before building.
- Automatic monthly billing for shops through the same gateway
- Self-serve shop sign-up with checks after going live
- Multi-location shop groups (one owner, several shops)
- Reviews and ratings after a completed appointment
- Waitlist / "notify me if an earlier slot opens"
- Recurring appointments ("every 3 weeks")
- Loyalty / punch cards, promo codes, gift cards
- Analytics for shops (revenue, utilisation, rebooking rate)
- Barber portfolio (photos of cuts) and style discovery
- Calendar sync (Google/Apple) for barbers
- Walk-in queue / live wait-time display for shops

## 3. Key flows

1. **Book**: Home → search or "near me" → shop → service → barber or "any" → date and slot → confirm (log in or enter phone) → confirmation and calendar invite
2. **Reschedule / cancel**: My bookings → booking → reschedule (same picker) or cancel (policy shown) → shop notified
3. **Barber day**: open app → today's schedule → tap a booking (client info, notes, history) → mark complete or no-show
4. **Vendor onboarding**: owner signs up → shop details and verification → admin approves → add services → invite staff and set their hours → publish storefront → share booking link / QR code
5. **Staff invite**: owner invites a barber → barber accepts via link/SMS → sees only their own schedule in shop mode. A barber already at another shop accepts with the same account, and their calendar covers both shops.

The shop's **public booking link** (`shortcut.app/b/<shop>`) is a key growth lever: barbers put it in their Instagram bio, so the website must support booking without installing the app.

## 4. Tech stack

One language (TypeScript) everywhere and a small team. Rows marked *built* show what the code uses; see section 13 for why it differs from the first proposal.

| Layer | Choice | Why |
|---|---|---|
| Mobile app | **React Native + Expo** | One codebase for iOS and Android, OTA updates, Expo push notifications |
| Website | **Next.js** (React) | Public booking pages (SEO, fast first load), barber dashboard, admin |
| Shared code | TypeScript monorepo (**pnpm workspaces**) | Shared types, validation (Zod), slot engine, translations. *Built:* pnpm workspaces without Turborepo (four packages don't need a build cache yet). |
| Backend / DB | **Postgres 16** | *Built:* plain Postgres with hand-written SQL migrations. Double booking is refused by exclusion constraints in the database. First proposal was Supabase. |
| Server logic | **Next.js** server (server actions + REST API at `/api/v1`) | *Built:* one server for the website, the dashboard and the mobile app's API. Phone sign-in with our own codes and sessions. |
| Notifications | Expo Push + SMS + Resend (email) | Reminders are core to reducing no-shows. Pick an SMS provider with good delivery and prices in Egypt (Twilio or a local provider). |
| Payments (v1.1) | **Egyptian gateway** (Paymob, Kashier or Geidea) | Not in the MVP. One gateway profile per shop so money goes to the shop; shops pay their barbers themselves. |
| i18n | Arabic + English, RTL | Built in from the start, not added later |
| Maps / search | Google Places or Mapbox; Postgres + PostGIS for "near me" | |
| Jobs | Outbox table + worker | *Built:* texts and pushes are written in the booking's transaction, then sent by a worker (`pnpm notifications:run --watch`, or a cron calling `/api/cron/notifications`; it also releases unpaid payment holds). |
| Hosting | Any Node host for web (Vercel works), managed Postgres, EAS for mobile builds | |
| Observability | Sentry, PostHog (product analytics) | |

### Repo layout (built)

```
shortcut/
├── apps/
│   ├── mobile/        # Expo app (clients + shop mode for staff)
│   └── web/           # Next.js: marketplace + storefronts, vendor dashboard, platform admin
├── packages/
│   ├── core/          # Domain logic: slots, policies, billing, schemas, Arabic/English (pure TS, tested)
│   └── db/            # SQL migrations, migration runner, Cairo demo seed
├── .github/workflows/ # CI: typecheck, tests against Postgres, build, end-to-end
└── docs/
```

## 5. Data model (first pass)

```
users            id, phone, email, name, is_platform_admin, created_at   -- every person, incl. clients
shops            id, name, slug, address, geo(point), timezone, phone, photos, policy_json,
                 status(pending|approved|suspended), approved_by?, approved_at?,
                 trial_ends_at, plan, monthly_fee_cents, gateway_account_id?   -- gateway is v1.1
shop_members     shop_id, user_id, role(owner|manager|barber), invited_at, accepted_at
                 -- the tenant/permission table: what a user can do inside a shop
barbers          id, shop_id, member_user_id?, display_name, bio, avatar, active
                 -- bookable staff profile, one per shop; can exist before the barber accepts an invite.
                 -- Once accepted, member_user_id links the same person's profiles across shops.
services         id, shop_id, name, duration_min, price_cents, currency, buffer_min, active
barber_services  barber_id, service_id, price_override_cents?, duration_override_min?
working_hours    id, barber_id, weekday, start_time, end_time            -- recurring weekly
availability_exceptions  id, barber_id, starts_at, ends_at, type(time_off|extra_hours)
bookings         id, shop_id, barber_id, client_id, service_id, starts_at, ends_at,
                 status(pending|confirmed|cancelled|completed|no_show), source(app|web|walk_in),
                 price_cents, notes, created_at, cancelled_at, cancel_reason
reviews          id, booking_id, rating, comment, created_at             -- v1.1
notifications    id, booking_id, channel, type, scheduled_for, sent_at, status
```

**Multi-tenancy:** every shop-owned table carries `shop_id`, and Postgres row-level security grants access through `shop_members` (owner/manager see the whole shop, barbers see their own bookings). Clients only see their own bookings plus public storefront data.

**No double-booking:** enforce it in the database with a Postgres exclusion constraint on `(barber_id, tstzrange(starts_at, ends_at))` for active bookings, not only in app code.

**Barbers at several shops:** a person with profiles at two shops must not be double-booked across them. Store the person's user id on each booking (`barber_user_id`, set once the invite is accepted) and add a second exclusion constraint on `(barber_user_id, tstzrange(starts_at, ends_at))`. Slot generation subtracts the person's bookings at every shop. Other shops only receive busy time ranges, never booking details, so tenant isolation holds.

## 6. Booking engine: the hard part

- **Slot generation** = working hours − exceptions − existing bookings (+ buffers), stepped by a slot interval (e.g. 15 min), filtered by service duration and booking window (e.g. bookable from 1h to 60 days ahead).
- **"Any barber"**: union of slots across eligible barbers; assign on confirm (e.g. the least busy barber).
- **Race conditions**: two people grabbing the same slot. Use a DB transaction plus the exclusion constraint; on conflict, return a friendly "slot just taken" message and fresh slots.
- **Time zones**: store UTC (`timestamptz`), compute in the shop's time zone (Africa/Cairo at launch), and handle DST changes.
- **Cross-shop barbers**: availability is per person, not per shop profile (see the data model).
- Keep this logic in `packages/core` as pure functions with thorough unit tests.

## 7. Non-functional requirements

- Booking flow loads fast on mobile data; public booking page Lighthouse score ≥ 90
- Privacy: collect minimal client data, data export and deletion in line with Egypt's personal data protection law, store consent for SMS
- Accessibility: WCAG AA on web; dynamic type and screen-reader support on mobile
- Localization: every screen works in Arabic (RTL) and English
- Security: row-level security per shop (tenant) and per role; automated tests that try cross-shop access; rate-limit OTP and booking endpoints

## 8. Milestones (rough)

| Phase | Weeks | Output |
|---|---|---|
| **0. Foundations** | 1 | Monorepo, CI (lint, typecheck, test), Supabase project, schema v1, design tokens |
| **1. Booking core** | 2–3 | Slot engine + tests, booking API, exclusion constraint, seed data |
| **2. Vendor side** | 3–5 | Shop signup + admin approval, staff invites and roles, services, hours, calendar (web dashboard first) |
| **3. Client side** | 4–6 | Public booking page (web), then mobile browse/book/manage |
| **4. Notifications** | 6–7 | Confirmations, reminders, cancellation notices |
| **5. Beta** | 8 | 3–5 pilot shops, feedback loop, bug bash, App Store / Play Store submission |
| **6. v1.1** | 9+ | Payments and deposits through an Egyptian gateway, automatic shop billing, reviews, waitlist, live walk-in queue |

## 9. Success metrics

- Time to book (target: under 30s median)
- Booking conversion from shop page
- No-show rate for pilot shops (before vs after)
- Approved vendor shops and time from signup to first booking
- Weekly active shops; bookings per shop per week
- Rebooking rate (clients who book again within 6 weeks)

## 10. Risks

| Risk | Mitigation |
|---|---|
| Shops won't switch from their current tool (paper, WhatsApp, Instagram DMs, other apps) | 3 months free, painless import, booking link as an instant win |
| Two-sided marketplace cold start | Start in Cairo and recruit shops area by area; each shop brings its own clients via its booking link, so the marketplace has supply before discovery matters |
| Data leaking between shops | One access check (`requireShopAccess`) on every shop read and write, composite keys tying barbers and services to their shop, cross-tenant tests in CI |
| Low-quality or fake vendors | Manual approval and verification before a shop goes live |
| SMS costs | Push first, SMS as fallback; pass costs through on paid plans |
| No-shows while there are no deposits | Reminders 24h and 2h before; shops can mark no-shows and see each client's history |
| Manual approval slows growth | Target a same-day approval; switch to self-serve once volume grows |
| Scheduling edge cases (DST, overlaps) | Pure-function engine, property-based tests |

## 11. Open questions

Settled on 16 Dec 2026: questions 1–7 and the name (see 1.1). Still open:

1. **Team and timeline:** who is building it, and is there a launch date?
2. **Monthly fee amount:** how much shops pay after the free 3 months. The code uses 500 EGP as a placeholder (`SHOP_MONTHLY_FEE`).
3. **SMS provider for Egypt:** Twilio is wired in; a local provider may deliver better and cost less.

## 12. Next steps

1. Answer the open questions above
2. Low-fidelity wireframes for the booking flow and the barber calendar, in Arabic and English
3. Scaffold the monorepo (Phase 0)
4. Build and test the slot engine first, including cross-shop availability: everything else depends on it

## 13. Implementation decisions (Dec 2026)

The MVP is built (see the README for how to run it). These choices were made while building, without waiting for a meeting; each is easy to revisit.

| Topic | Decision | Why |
|---|---|---|
| Backend | Plain Postgres + the Next.js server instead of Supabase | Booking rules (exclusion constraints, one calendar per person, policy checks) live in SQL and TypeScript we control and test; no vendor lock-in; one server for web and mobile. |
| Tenant isolation | Checked in the service layer (`requireShopAccess`), not row-level security | All data access goes through one server, so one gate is easier to test than policies on every table. Cross-shop tests cover it. |
| Double booking | Two exclusion constraints: per barber profile, and per person across shops | The database refuses overlaps even when two requests race. |
| Barbers at two shops | Linking a profile to a person whose bookings clash with another shop is refused; the invite stays open with a note | Never silently double-book; the shop moves one booking, then the barber signs in again. |
| Sign-in | Phone + 6-digit code, sessions stored as hashes; cookie on web, bearer token in the app | No passwords; works the same on web and mobile. Codes show on screen in development (and with `SHOW_DEV_CODES=true` on demos). |
| Payments | Paymob, Kashier and Geidea are all built in; the platform admin picks one active gateway (test or live) and enters its keys, stored AES-256-GCM encrypted. The platform's merchant account collects; shop balances and payouts are tracked and paid out by hand. | One merchant account means shops need no gateway contract to start. Adding automatic split payouts later only changes the payout step. |
| Payment rules | Each shop picks: at the shop, optional, deposit (% of the price, rounded up to a whole pound) or full price. A required payment holds the slot for 15 minutes; notifications go out only once paid; unpaid holds are released by the worker. Refunds are automatic for late payments, in-time client cancellations, and shop declines or cancellations. No gateway on = everyone pays at the shop. | Deposits cut no-shows without forcing every client to pay online. |
| Gateway details | Built from the providers' published hosted-checkout flows, cross-checked against two open-source SDKs per gateway because the official docs could not be reached from the build machine. Callbacks are verified (Paymob HMAC-SHA512, Kashier HMAC-SHA256, Geidea by order lookup) and logged. | Run one test-mode payment and refund per gateway before going live. |
| Shop billing | First approval starts 3 free months and fixes the shop's fee; admins record payments (1–12 months) and the paid period extends without gaps; overdue after a 14-day grace period. Overdue shops are flagged, not suspended automatically. | Settled decision 2; automatic suspension can come once billing is automatic. |
| Languages | Arabic and English everywhere, Arabic by default; English source text is the key; Arabic uses Latin digits | One dictionary for web, mobile and texts. Latin digits keep times, prices and phone numbers unambiguous. Texts go out in each person's saved language. |
| RTL | `dir` on the web page with CSS logical properties; on mobile a root `direction` style (native RTL mirroring off) | The app switches language instantly, without a restart. |
| Demo data | Cairo shops in EGP; demo accounts on fictional US 555 numbers | Egypt has no reserved range of fictional numbers, and a configured SMS provider must never text a real person. |
| Walk-ins | Added to the calendar by staff (source `walk_in`) | Settled decision 7. |
