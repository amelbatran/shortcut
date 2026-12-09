# Shortcut: Product & Technical Plan

> Status: **Draft v0.2**: multi-vendor marketplace where **shops** are the vendors. This is a starting point to react to, not a final spec.
> Open questions are collected at the bottom. Answering them will reshape parts of this plan.

## 1. Vision

Shortcut is a **multi-vendor marketplace for barbershops**: a mobile app and website where clients **find a shop, see real availability, and book in under 30 seconds**. Each shop is a vendor on the platform with its own storefront, staff, services, prices, policies and payouts. For shops, it replaces the paper book, Instagram DMs and missed calls with one calendar, automatic reminders and fewer no-shows.

### Marketplace model
- **Vendors are shops, not individual barbers.** Only a shop can sign up and sell on Shortcut. Barbers are staff members inside a shop and do not have their own storefront, pricing or payouts.
- Clients get one account and can book at any shop on the platform.
- The platform onboards and approves shops, takes a commission and/or subscription, and handles payments and payouts to each shop.

### Who uses it

| Persona | Needs |
|---|---|
| **Client** | Find a nearby or favourite barber, see prices and open slots, book, reschedule or cancel easily, get reminders. |
| **Shop owner** (the vendor) | Sign up the shop, set up the storefront, services and prices, add staff, set policies, receive payouts, see bookings and revenue across staff. Can own more than one location. |
| **Shop manager** | Day-to-day running: manage staff schedules, the calendar, walk-ins and client issues. No access to payouts or billing. |
| **Barber** (staff of a shop) | See and manage their own schedule, block time off, mark bookings complete or no-show. Cannot change shop prices or settings. |
| **Platform admin (us)** | Approve and verify shops, set commission and plans, handle support, disputes and refunds, moderate reviews. |

## 2. Scope

### MVP (v1): "book a cut"

**Client side**
- Browse or search **shops** (by name, location, service, price or rating, with a map/list view)
- Shop storefront page, with its barbers listed inside it: photos, services, prices, durations, reviews, address and hours
- Pick a service, then a barber (or "any available"), then a time slot, then confirm
- Account via phone number (SMS OTP) or email; guest booking with a phone number
- My bookings: upcoming and past, reschedule, cancel (within the shop's policy)
- Reminders: confirmation, plus reminders 24h and 2h before (push and/or SMS)

**Vendor (shop) side**
- Shop signup and **vendor verification** (business details, address, owner ID), then approval by a platform admin before going live
- Storefront: profile, photos, address, hours, services (name, price, duration, buffer)
- Staff management: invite barbers and managers by phone or email, assign roles and which services each barber does
- Weekly working hours per barber, breaks, time off, one-off overrides
- Calendar (day/week) with bookings; add walk-ins and manual bookings
- Booking notifications; accept automatically (default) or approve manually
- Cancellation policy settings

**Platform**
- Booking engine with correct slot generation and no double-booking
- Time-zone-safe scheduling
- Basic admin panel: vendor approval queue, shop list, suspend/unsuspend, booking lookup
- Strict tenant isolation: one shop can never see another shop's clients, bookings or revenue

### v1.1 and later (not in MVP)
- Online payments: deposits, prepay, no-show fees via Stripe Connect (each shop is a connected account; platform takes an application fee)
- Vendor billing: subscription plans per shop and/or commission per booking
- Multi-location shop groups (one owner, several shops)
- Reviews and ratings after a completed appointment
- Waitlist / "notify me if an earlier slot opens"
- Recurring appointments ("every 3 weeks")
- Loyalty / punch cards, promo codes, gift cards
- Analytics for shops (revenue, utilisation, rebooking rate)
- Barber portfolio (photos of cuts) and style discovery
- Calendar sync (Google/Apple) for barbers
- Multi-language support
- Walk-in queue / live wait-time display for shops

## 3. Key flows

1. **Book**: Home → search or "near me" → shop → service → barber or "any" → date and slot → confirm (log in or enter phone) → confirmation and calendar invite
2. **Reschedule / cancel**: My bookings → booking → reschedule (same picker) or cancel (policy shown) → shop notified
3. **Barber day**: open app → today's schedule → tap a booking (client info, notes, history) → mark complete or no-show
4. **Vendor onboarding**: owner signs up → shop details and verification → admin approves → add services → invite staff and set their hours → publish storefront → share booking link / QR code
5. **Staff invite**: owner invites a barber → barber accepts via link/SMS → sees only their own schedule in barber mode

The shop's **public booking link** (`shortcut.app/b/<shop>`) is a key growth lever: barbers put it in their Instagram bio, so the website must support booking without installing the app.

## 4. Proposed tech stack

The defaults favour one language (TypeScript) everywhere and a small team.

| Layer | Choice | Why |
|---|---|---|
| Mobile app | **React Native + Expo** | One codebase for iOS and Android, OTA updates, Expo push notifications |
| Website | **Next.js** (React) | Public booking pages (SEO, fast first load), barber dashboard, admin |
| Shared code | TypeScript monorepo (**pnpm + Turborepo**) | Shared types, validation (Zod), API client, UI tokens |
| Backend / DB | **Supabase** (Postgres + Auth + Realtime + Storage) | Managed Postgres with row-level security, phone OTP auth, realtime calendar updates |
| Server logic | Supabase Edge Functions or a small Node API (Hono/Fastify) | Booking transactions, notifications, webhooks |
| Notifications | Expo Push + **Twilio** (SMS) + Resend (email) | Reminders are core to reducing no-shows |
| Payments (v1.1) | **Stripe Connect** (Express accounts) | One connected account per shop; payouts go to shops, platform keeps an application fee. Shops pay their barbers themselves. |
| Maps / search | Google Places or Mapbox; Postgres + PostGIS for "near me" | |
| Jobs | Scheduled reminders via pg_cron or a queue | |
| Hosting | Vercel (web), Supabase (backend), EAS (mobile builds) | |
| Observability | Sentry, PostHog (product analytics) | |

*Alternative if we want more control:* NestJS or Fastify + Prisma on Postgres (Railway/Fly/AWS) instead of Supabase. More work up front, but no vendor lock-in.

### Repo layout (proposed)

```
shortcut/
├── apps/
│   ├── mobile/        # Expo app (clients + barber mode)
│   └── web/           # Next.js: marketplace + storefronts, vendor dashboard, platform admin
├── packages/
│   ├── core/          # Domain logic: slot generation, policies, types (pure TS, well tested)
│   ├── api/           # Typed API client
│   ├── ui/            # Shared design tokens / components
│   └── config/        # eslint, tsconfig, etc.
├── supabase/          # migrations, seed data, edge functions
└── docs/
```

## 5. Data model (first pass)

```
users            id, phone, email, name, is_platform_admin, created_at   -- every person, incl. clients
shops            id, name, slug, address, geo(point), timezone, phone, photos, policy_json,
                 status(pending|approved|suspended), stripe_account_id?, plan, commission_bps
shop_members     shop_id, user_id, role(owner|manager|barber), invited_at, accepted_at
                 -- the tenant/permission table: what a user can do inside a shop
barbers          id, shop_id, member_user_id?, display_name, bio, avatar, active
                 -- bookable staff profile; can exist before the barber accepts an invite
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

## 6. Booking engine: the hard part

- **Slot generation** = working hours − exceptions − existing bookings (+ buffers), stepped by a slot interval (e.g. 15 min), filtered by service duration and booking window (e.g. bookable from 1h to 60 days ahead).
- **"Any barber"**: union of slots across eligible barbers; assign on confirm (e.g. the least busy barber).
- **Race conditions**: two people grabbing the same slot. Use a DB transaction plus the exclusion constraint; on conflict, return a friendly "slot just taken" message and fresh slots.
- **Time zones**: store UTC (`timestamptz`), compute in the shop's time zone, and handle DST changes.
- Keep this logic in `packages/core` as pure functions with thorough unit tests.

## 7. Non-functional requirements

- Booking flow loads fast on mobile data; public booking page Lighthouse score ≥ 90
- Privacy: collect minimal client data, GDPR/CCPA-style data export and deletion, store consent for SMS
- Accessibility: WCAG AA on web; dynamic type and screen-reader support on mobile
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
| **6. v1.1** | 9+ | Payments and deposits, reviews, waitlist |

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
| Shops won't switch from their current tool (Booksy, Fresha, Square, paper) | Free tier, painless import, booking link as an instant win |
| Two-sided marketplace cold start | Recruit shops city by city; each shop brings its own clients via its booking link, so the marketplace has supply before discovery matters |
| Data leaking between shops | RLS on every table, cross-tenant tests in CI |
| Low-quality or fake vendors | Manual approval and verification before a shop goes live |
| SMS costs | Push first, SMS as fallback; pass costs through on paid plans |
| Scheduling edge cases (DST, overlaps) | Pure-function engine, property-based tests |

## 11. Open questions

1. **Target market and launch city/country?** This drives currency, SMS provider, payments and language.
2. **Business model?** Monthly subscription per shop, commission per booking, or both? Free for clients?
3. **Vendor approval:** manual review by us, or self-serve with checks afterwards?
4. **Payments in MVP?** Deposits are the strongest no-show fix, but they add Stripe onboarding friction.
5. **One app or two?** A single app with a "shop mode" for staff (proposed), or a separate vendor app?
6. **Can a barber work at more than one shop?** The data model allows it (one user, several `shop_members` rows); confirm it's wanted.
7. **Walk-ins / queueing:** important for the target shops?
8. **Team and timeline:** who is building it, and is there a launch date?
9. **Branding:** is the name "Shortcut" final? Any existing designs?

## 12. Next steps

1. Answer the open questions above
2. Low-fidelity wireframes for the booking flow and the barber calendar
3. Scaffold the monorepo (Phase 0)
4. Build and test the slot engine first: everything else depends on it
