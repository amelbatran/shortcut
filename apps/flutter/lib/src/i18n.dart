import 'dart:convert';

import 'package:flutter/services.dart' show rootBundle;
import 'package:flutter/widgets.dart';
import 'package:timezone/timezone.dart' as tz;

/// The app's two languages. Arabic (Cairo) is the default.
enum AppLocale {
  ar('العربية'),
  en('English');

  const AppLocale(this.label);
  final String label;

  static AppLocale parse(String? s) => s == 'en' ? AppLocale.en : AppLocale.ar;
}

/// The shared dictionaries, exported from packages/core by `pnpm flutter:i18n`.
class Dictionaries {
  Dictionaries(this.ar, this.en);
  final Map<String, dynamic> ar;
  final Map<String, dynamic> en;

  static Future<Dictionaries> load() async {
    Future<Map<String, dynamic>> read(String l) async =>
        jsonDecode(await rootBundle.loadString('assets/i18n/$l.json')) as Map<String, dynamic>;
    return Dictionaries(await read('ar'), await read('en'));
  }
}

const _rtl = r'[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]';
final _rtlRe = RegExp(_rtl);

const _monthsEn = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const _monthsAr = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const _daysEn = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _daysAr = ['الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];

/// Text and formatting, matching packages/core/src/i18n (checked against its
/// output in test/format_test.dart).
class I18n {
  I18n(this.locale, Dictionaries d)
      : _dict = locale == AppLocale.ar ? d.ar : d.en,
        _en = d.en;

  final AppLocale locale;
  final Map<String, dynamic> _dict;
  final Map<String, dynamic> _en;

  bool get isAr => locale == AppLocale.ar;
  TextDirection get dir => isAr ? TextDirection.rtl : TextDirection.ltr;

  dynamic _lookup(String key) => _dict[key] ?? _en[key] ?? key;

  /// In Arabic every text value is isolated; in English only right-to-left ones,
  /// so an Arabic name doesn't pull the numbers next to it out of order.
  String _fill(String text, Map<String, Object>? vars) {
    if (vars == null) return text;
    return text.replaceAllMapped(RegExp(r'\{(\w+)\}'), (m) {
      final k = m.group(1)!;
      if (!vars.containsKey(k)) return m.group(0)!;
      final v = vars[k]!;
      final wrap = v is String && v.isNotEmpty && !v.startsWith(RegExp('https?://')) && (isAr || _rtlRe.hasMatch(v));
      return wrap ? '\u2068$v\u2069' : '$v';
    });
  }

  /// Translates an English source string; unknown strings show as written.
  String t(String key, [Map<String, Object>? vars]) {
    final v = _lookup(key);
    return _fill(v is String ? v : (v as Map)['other'] as String, vars);
  }

  /// Plural-aware: the key's {n} is filled with n.
  String tn(String key, int n, [Map<String, Object>? vars]) {
    final v = _lookup(key);
    String text;
    if (v is String) {
      text = v;
    } else {
      final forms = (v as Map).cast<String, dynamic>();
      text = (n == 0 ? forms['zero'] as String? : null) ?? forms[_plural(n)] as String? ?? forms['other'] as String;
    }
    return _fill(text, {'n': n, ...?vars});
  }

  String _plural(int n) {
    if (!isAr) return n == 1 ? 'one' : 'other';
    final r = n % 100;
    if (n == 0) return 'zero';
    if (n == 1) return 'one';
    if (n == 2) return 'two';
    if (r >= 3 && r <= 10) return 'few';
    if (r >= 11 && r <= 99) return 'many';
    return 'other';
  }

  String price(int cents, String currency) {
    final whole = cents % 100 == 0;
    final value = cents / 100;
    final fixed = value.toStringAsFixed(whole ? 0 : 2);
    final parts = fixed.split('.');
    final int_ = parts[0].replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');
    final amount = parts.length > 1 ? '$int_.${parts[1]}' : int_;
    if (isAr) return currency == 'EGP' ? '\u200f$amount\u00a0ج.م.\u200f' : '\u200f$amount\u00a0$currency\u200f';
    return '$currency\u00a0$amount';
  }

  String duration(int minutes) {
    final h = minutes ~/ 60, m = minutes % 60;
    if (isAr) return h > 0 ? (m > 0 ? '$h س $m د' : '$h س') : '$m دقيقة';
    return h > 0 ? (m > 0 ? '$h h $m min' : '$h h') : '$m min';
  }

  // Dates, always shown in the shop's time zone.

  tz.TZDateTime at(String iso, String zone) => tz.TZDateTime.from(DateTime.parse(iso), tz.getLocation(zone));
  tz.TZDateTime today(String zone) {
    final now = tz.TZDateTime.now(tz.getLocation(zone));
    return tz.TZDateTime(now.location, now.year, now.month, now.day);
  }

  String _weekday(int wd, {bool short = false}) => isAr ? _daysAr[wd - 1] : (short ? _daysEn[wd - 1].substring(0, 3) : _daysEn[wd - 1]);
  String _month(int m, {bool short = false}) => isAr ? _monthsAr[m - 1] : (short ? _monthsEn[m - 1].substring(0, 3) : _monthsEn[m - 1]);
  String _clock(int hour, int minute) {
    final h = hour % 12 == 0 ? 12 : hour % 12;
    final mm = minute.toString().padLeft(2, '0');
    final ampm = isAr ? (hour < 12 ? 'ص' : 'م') : (hour < 12 ? 'AM' : 'PM');
    return '$h:$mm $ampm';
  }

  String timeOf(DateTime d) => _clock(d.hour, d.minute);
  String dayOf(DateTime d) => '${_weekday(d.weekday, short: true)} ${d.day} ${_month(d.month, short: true)}';
  String dowOf(DateTime d) => isAr ? _weekday(d.weekday) : _weekday(d.weekday, short: true).toUpperCase();
  String weekdayShortOf(DateTime d) => _weekday(d.weekday, short: true);
  String dayMonthOf(DateTime d) => '${_weekday(d.weekday)} ${d.day} ${_month(d.month)}';
  String monthYearOf(DateTime d) => '${_month(d.month)} ${d.year}';

  String time(String iso, String zone) => timeOf(at(iso, zone));
  String day(String iso, String zone) => dayOf(at(iso, zone));
  String dayTime(String iso, String zone) => '${day(iso, zone)}${isAr ? '،' : ','} ${time(iso, zone)}';
  String dow(String iso, String zone) => dowOf(at(iso, zone));
  String dom(String iso, String zone) => '${at(iso, zone).day}';

  /// Weekday name, 1 = Monday … 7 = Sunday.
  String weekday(int n, {bool short = false}) => _weekday(n, short: short);

  /// Minutes after midnight as a clock time ("6:30 PM").
  String clock(int minutes) => _clock((minutes ~/ 60) % 24, minutes % 60);
}
