# Shortcut for Flutter

A Flutter client for Shortcut, alongside the Expo app in `apps/mobile`. It talks to
the same `/api/v1` API with a bearer token and covers the same ground:

- **Explore**: search, filters, your next booking, shops with their next free time
- **Shop**: services, barbers, reviews, hours, save to favourites
- **Book**: service, barber or "any available", day, time, notes, online payment
  (Paymob, Kashier or Geidea, whichever the platform admin turned on)
- **Bookings**: upcoming and past, detail, pay, directions, reschedule, cancel, review
- **Saved** shops, **Profile** (name, reminder texts, language, sign out, delete account)
- **Shop mode** for staff: the day's bookings, accept or decline, done or no-show

Arabic is the default, laid out right to left; English is one tap away in Profile.
Colours and the logo come from the brand book (see `docs/BRAND.md`).

## Run it

```sh
cd apps/flutter
flutter pub get
flutter run                                              # uses the live server
flutter run --dart-define=API_URL=http://10.0.2.2:3000   # Android emulator, local server
flutter run -d chrome --dart-define=API_URL=http://localhost:3000
```

It needs Flutter 3.50 or later (Material comes from `package:material_ui`).

## Shared text and brand

The Arabic and English text, and the logo artwork, live in `packages/core` and are
shared with the website and the Expo app. After changing any of them, run from the
repository root:

```sh
pnpm flutter:i18n
```

It writes `assets/i18n/*.json`, `lib/src/brand.g.dart` and the formatter fixtures
the Dart tests use, so prices, dates and plurals read exactly as they do on the web.
CI fails if these are out of date.

## Tests

```sh
flutter analyze && flutter test
```

- `format_test.dart`: prices, durations, plurals and Cairo dates match `packages/core`
- `strings_test.dart`: every string the app shows has an Arabic translation
- `app_test.dart`: the app opens in Arabic, switches language, and handles payment links

## Notes

- Bundle id `app.shortcut.flutter`, so it installs next to the Expo app (`app.shortcut.client`).
- The payment page returns to `shortcut://booking/<id>`; both platforms register the scheme.
- Push notifications aren't wired up yet: the server sends Expo push tokens, so
  this app gets text reminders until it registers with Firebase/APNs.
