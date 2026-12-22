import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../widgets.dart';

/// Service filters: label and the search text they set.
const serviceFilters = [('All', ''), ('Haircut', 'cut'), ('Beard', 'beard'), ('Color', 'color'), ('Blow-dry', 'blow'), ('Kids', 'kids')];

/// Day filters: label and the server's `available` value.
const dayFilters = [('Any time', ''), ('Today', 'today'), ('Tomorrow', 'tomorrow'), ('This weekend', 'weekend')];

/// The shop search URL for a query, a day filter and (optionally) where the person is.
String shopsPath({String query = '', String day = '', double? lat, double? lng, int limit = 30}) {
  final q = <String, String>{
    'limit': '$limit',
    if (query.isNotEmpty) 'q': query,
    if (day.isNotEmpty) 'available': day,
    if (lat != null && lng != null) ...{'lat': lat.toStringAsFixed(5), 'lng': lng.toStringAsFixed(5)},
  };
  return Uri(path: '/api/v1/shops', queryParameters: q).toString();
}

/// The two chip rows under the search field: days, then services.
class FilterChips extends StatelessWidget {
  const FilterChips({super.key, required this.query, required this.day, required this.onQuery, required this.onDay, this.onDark = false});
  final String query, day;
  final ValueChanged<String> onQuery, onDay;
  final bool onDark;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
      ChipRow(children: [
        for (final (label, value) in dayFilters) AppChip(i.t(label), on: day == value, onTap: () => onDay(value)),
      ]),
      const SizedBox(height: 8),
      ChipRow(children: [
        for (final (label, value) in serviceFilters) AppChip(i.t(label), on: query == value, onTap: () => onQuery(value)),
      ]),
    ]);
  }
}
