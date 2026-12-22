import 'dart:convert';
import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shortcut/main.dart';
import 'package:shortcut/src/api.dart';
import 'package:shortcut/src/app_state.dart';
import 'package:shortcut/src/i18n.dart';
import 'package:shortcut/src/router.dart';
import 'package:timezone/data/latest.dart' as tzdata;

Map<String, dynamic> _read(String f) => jsonDecode(File(f).readAsStringSync()) as Map<String, dynamic>;

/// A stand-in for the Shortcut API with the demo shops.
http.Client fakeApi(List<http.Request> seen) => MockClient((req) async {
      seen.add(req);
      final body = switch (req.url.path) {
        '/api/v1/shops' => {
            'shops': [
              {'id': 's1', 'name': 'Zamalek Barber House', 'slug': 'zamalek-barber-house', 'city': 'Cairo', 'timezone': 'Africa/Cairo', 'rating': 4.9, 'reviewCount': 53, 'minPriceCents': 10000, 'currency': 'EGP', 'distanceKm': null, 'nextFreeAt': null},
            ],
          },
        _ => {'error': {'message': 'Not found'}},
      };
      return http.Response(jsonEncode(body), body.containsKey('error') ? 404 : 200, headers: {'content-type': 'application/json; charset=utf-8'});
    });

void main() {
  tzdata.initializeTimeZones();
  final dicts = Dictionaries(_read('assets/i18n/ar.json'), _read('assets/i18n/en.json'));

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    FlutterSecureStorage.setMockInitialValues({});
  });

  Future<(AppState, List<http.Request>)> start(WidgetTester tester, {String? lang}) async {
    final seen = <http.Request>[];
    late AppState state;
    state = AppState(dicts, api: Api(locale: () => state.i18n.locale.name, offlineMessage: () => 'offline', client: fakeApi(seen)));
    await state.init(deviceLanguage: lang);
    await tester.pumpWidget(ShortcutApp(state: state, router: buildRouter()));
    await tester.pumpAndSettle();
    return (state, seen);
  }

  testWidgets('opens in Arabic, right to left, and lists shops', (tester) async {
    final (_, seen) = await start(tester);
    expect(find.text('ابحث عن صالون أو خدمة'), findsOneWidget);
    expect(find.text('Zamalek Barber House'), findsOneWidget);
    expect(Directionality.of(tester.element(find.text('Zamalek Barber House'))), TextDirection.rtl);
    expect(seen.first.headers['Accept-Language'], 'ar');
    expect(seen.first.headers['X-Client'], 'mobile');
  });

  testWidgets('switches to English from the profile tab without a restart', (tester) async {
    final (state, _) = await start(tester);
    await tester.tap(find.text('حسابي'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('English'));
    await tester.pumpAndSettle();
    expect(state.i18n.locale, AppLocale.en);
    expect(find.text('Profile'), findsWidgets);
    expect(Directionality.of(tester.element(find.text('Language'))), TextDirection.ltr);
    expect((await SharedPreferences.getInstance()).getString('shortcut.locale'), 'en');
  });

  testWidgets('the bookings tab asks people to sign in', (tester) async {
    await start(tester, lang: 'en');
    await tester.tap(find.text('Bookings').last);
    await tester.pumpAndSettle();
    expect(find.text('Sign in to see your bookings.'), findsOneWidget);
  });

  test('payment return links open the booking', () {
    expect(routeForLink(Uri.parse('shortcut://booking/abc?payment=paid')), '/booking/abc?payment=paid');
    expect(routeForLink(Uri.parse('https://example.com/booking/abc')), isNull);
  });

  test('deposits round up to a whole pound and never exceed the price', () {
    expect(requiredOnlineCents(15000, 'deposit', 30), 4500);
    expect(requiredOnlineCents(12050, 'deposit', 30), 3700);
    expect(requiredOnlineCents(50, 'deposit', 30), 50);
    expect(requiredOnlineCents(15000, 'full', 30), 15000);
    expect(requiredOnlineCents(15000, 'optional', 30), 0);
  });
}
