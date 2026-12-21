import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:shortcut/src/i18n.dart';
import 'package:timezone/data/latest.dart' as tzdata;

/// The Dart formatters must read exactly like packages/core's, whose output
/// `pnpm flutter:i18n` saves in test/fixtures/format.json.
void main() {
  tzdata.initializeTimeZones();
  Map<String, dynamic> read(String f) => jsonDecode(File(f).readAsStringSync()) as Map<String, dynamic>;
  final dicts = Dictionaries(read('assets/i18n/ar.json'), read('assets/i18n/en.json'));
  final fixtures = read('test/fixtures/format.json');

  for (final locale in AppLocale.values) {
    group(locale.name, () {
      final i = I18n(locale, dicts);
      final f = fixtures[locale.name] as Map<String, dynamic>;
      test('prices', () {
        for (final p in f['price'] as List) {
          expect(i.price(p[0] as int, p[1] as String), p[2]);
        }
      });
      test('durations', () {
        for (final d in f['duration'] as List) {
          expect(i.duration(d[0] as int), d[1]);
        }
      });
      test('plurals', () {
        for (final p in f['plural'] as List) {
          expect(i.tn('{n} reviews', p[0] as int), p[1], reason: 'n = ${p[0]}');
        }
      });
      test('placeholders', () {
        expect(i.t('{service} with {barber}', {'service': 'Fade', 'barber': 'Karim'}), (f['fill'] as List).first);
      });
      test('dates in the shop time zone', () {
        for (final d in (f['date'] as List).cast<Map<String, dynamic>>()) {
          final iso = d['iso'] as String, zone = d['zone'] as String;
          expect(i.time(iso, zone), d['time'], reason: iso);
          expect(i.day(iso, zone), d['day'], reason: iso);
          expect(i.dayTime(iso, zone), d['dayTime'], reason: iso);
          expect(i.dow(iso, zone), d['dow'], reason: iso);
          expect(i.dom(iso, zone), d['dom'], reason: iso);
        }
        for (final w in f['weekday'] as List) {
          expect(i.weekday(w[0] as int, short: true), w[1]);
        }
        for (final c in f['clock'] as List) {
          expect(i.clock(c[0] as int), c[1]);
        }
      });
    });
  }

  test('an Arabic name in English text is isolated, Latin names are not', () {
    final en = I18n(AppLocale.en, dicts);
    expect(en.t('{service} with {barber}', {'service': 'فيد سيجنتشر', 'barber': 'Karim'}), '\u2068فيد سيجنتشر\u2069 with Karim');
  });
}
