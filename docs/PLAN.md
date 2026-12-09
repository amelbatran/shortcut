# Shortcut: Product & Technical Plan

> Status: **Draft v0.1**. This is a starting point to react to, not a final spec.
> Open questions are collected at the bottom. Answering them will reshape parts of this plan.

## 1. Vision

Shortcut is a mobile app and website that lets people **find a barber, see real availability, and book in under 30 seconds**. For barbers and shops, it replaces the paper book, Instagram DMs and missed calls with one calendar, automatic reminders and fewer no-shows.

### Who uses it

| Persona | Needs |
|---|---|
| **Client** | Find a nearby or favourite barber, see prices and open slots, book, reschedule or cancel easily, get reminders. |
| **Barber** (independent or chair renter) | Set services and hours, manage the calendar, block time off, cut down no-shows, get paid. |
| **Shop owner / manager** | Manage several barbers, shared shop profile, see bookings and revenue across staff. |
| **Admin (us)** | Onboard shops, handle support and disputes, moderate reviews. |

## 2. Scope

### MVP (v1): "book a cut"

**Client side**
- Browse or search barbers and shops (by name or location, with a map/list view)
- Shop and barber profile: photos, services, prices, durations, reviews, address and hours
- Pick a service, then a barber (or "any available"), then a time slot, then confirm
- Account via phone number (SMS OTP) or email; guest booking with a phone number
- My bookings: upcoming and past, reschedule, cancel (within the shop's policy)
- Reminders: confirmation, plus reminders 24h and 2h before (push and/or SMS)

**Barber / shop side**
- Onboarding: shop profile, barbers, services (name, price, duration, buffer)
- Weekly working hours per barber, breaks, time off, one-off overrides
- Calendar (day/week) with bookings; add walk-ins and manual bookings
- Booking notifications; accept automatically (default) or approve manually
- Cancellation policy settings

**Platform**
- Booking engine with correct slot generation and no double-booking
- Time-zone-safe scheduling
- Basic admin panel

### v1.1 and later (not in MVP)
- Online payments: deposits, prepay, no-show fees (Stripe Connect)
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
4. **Shop onboarding**: sign up → shop details → add services → add barbers and hours → publish → share booking link / QR code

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
| Payments (v1.1) | **Stripe Connect** | Payouts to shops and barbers, deposits, no-show fees |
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
│   └── web/           # Next.js: public booking pages, shop dashboard, admin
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
users            id, phone, email, name, role(client|barber|owner|admin), created_at
shops            id, owner_id, name, slug, address, geo(point), timezone, phone, photos, policy_json
barbers          id, shop_id, user_id?, display_name, bio, avatar, active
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
- Security: row-level security so barbers only see their own shop's data; rate-limit OTP and booking endpoints

## 8. Milestones (rough)

| Phase | Weeks | Output |
|---|---|---|
| **0. Foundations** | 1 | Monorepo, CI (lint, typecheck, test), Supabase project, schema v1, design tokens |
| **1. Booking core** | 2–3 | Slot engine + tests, booking API, exclusion constraint, seed data |
| **2. Shop side** | 3–5 | Onboarding, services, hours, calendar (web dashboard first) |
| **3. Client side** | 4–6 | Public booking page (web), then mobile browse/book/manage |
| **4. Notifications** | 6–7 | Confirmations, reminders, cancellation notices |
| **5. Beta** | 8 | 3–5 pilot shops, feedback loop, bug bash, App Store / Play Store submission |
| **6. v1.1** | 9+ | Payments and deposits, reviews, waitlist |

## 9. Success metrics

- Time to book (target: under 30s median)
- Booking conversion from shop page
- No-show rate for pilot shops (before vs after)
- Weekly active shops; bookings per shop per week
- Rebooking rate (clients who book again within 6 weeks)

## 10. Risks

| Risk | Mitigation |
|---|---|
| Shops won't switch from their current tool (Booksy, Fresha, Square, paper) | Free tier, painless import, booking link as an instant win |
| Two-sided marketplace cold start | Launch as a **tool for shops first** (their own clients via their link); marketplace discovery comes later |
| SMS costs | Push first, SMS as fallback; pass costs through on paid plans |
| Scheduling edge cases (DST, overlaps) | Pure-function engine, property-based tests |

## 11. Open questions

1. **Target market and launch city/country?** This drives currency, SMS provider, payments and language.
2. **Business model?** Subscription per shop or barber, per-booking fee, payment processing margin, or free for clients only?
3. **Shop-first tool or consumer marketplace** at launch? (Recommendation: shop-first.)
4. **Payments in MVP?** Deposits are the strongest no-show fix, but they add Stripe onboarding friction.
5. **One app or two?** A single app with a "barber mode" (proposed), or a separate barber app?
6. **Walk-ins / queueing:** important for the target shops?
7. **Team and timeline:** who is building it, and is there a launch date?
8. **Branding:** is the name "Shortcut" final? Any existing designs?

## 12. Next steps

1. Answer the open questions above
2. Low-fidelity wireframes for the booking flow and the barber calendar
3. Scaffold the monorepo (Phase 0)
4. Build and test the slot engine first: everything else depends on it
