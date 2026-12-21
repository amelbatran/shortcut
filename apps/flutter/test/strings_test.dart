import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Every text the app shows must have an Arabic translation in the shared
/// dictionary (packages/core/src/i18n/ar), or Arabic users see English.
void main() {
  test('every string in lib/ is translated', () {
    final ar = jsonDecode(File('assets/i18n/ar.json').readAsStringSync()) as Map<String, dynamic>;
    final keys = <String>{};
    final call = RegExp(r"""\b(?:t|tn)\(\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")""");
    for (final f in Directory('lib').listSync(recursive: true).whereType<File>().where((f) => f.path.endsWith('.dart'))) {
      for (final m in call.allMatches(f.readAsStringSync())) {
        keys.add((m.group(1) ?? m.group(2))!.replaceAll(r"\'", "'"));
      }
    }
    // Keys looked up through a table rather than a literal.
    keys.addAll(['Confirmed', 'Completed', 'Waiting for shop', 'Cancelled', 'Declined', 'Missed', "You're booked", 'Request sent', 'Booking cancelled', 'The shop declined', 'Thanks for visiting', 'Missed appointment', 'All', 'Fade', 'Beard', 'Shave', 'Kids', 'owner', 'manager', 'barber']);
    final missing = keys.where((k) => !ar.containsKey(k)).toList()..sort();
    expect(missing, isEmpty);
  });
}
