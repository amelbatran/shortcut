import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'shop_row.dart';

const _filters = [('All', ''), ('Fade', 'fade'), ('Beard', 'beard'), ('Shave', 'shave'), ('Kids', 'kids')];

class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});
  @override
  State<ExploreScreen> createState() => _ExploreState();
}

class _ExploreState extends State<ExploreScreen> {
  final _q = TextEditingController();
  String _query = '';
  List<ShopCard>? _shops;
  Booking? _next;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_shops == null && _error == null) _load();
  }

  Future<void> _load() async {
    final app = AppScope.read(context);
    try {
      final q = _query.isEmpty ? '' : '&q=${Uri.encodeQueryComponent(_query)}';
      final shops = ShopCard.list((await app.api.get('/api/v1/shops?limit=30$q'))['shops']);
      Booking? next;
      if (app.user != null) {
        final upcoming = Booking.list((await app.api.get('/api/v1/bookings'))['upcoming']);
        next = upcoming.isEmpty ? null : upcoming.first;
      }
      if (mounted) setState(() { _shops = shops; _next = next; _error = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  void _search(String q) {
    setState(() {
      _query = q.trim();
      _shops = null;
    });
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final next = _next;
    return SafeArea(
      bottom: false,
      child: AppPage(
        onRefresh: _load,
        children: [
          const Align(alignment: AlignmentDirectional.centerStart, child: Wordmark(height: 22)),
          H1(i.t('Book your next cut')),
          TextField(
            controller: _q,
            textInputAction: TextInputAction.search,
            onSubmitted: _search,
            decoration: InputDecoration(hintText: i.t('Search shops or services'), prefixIcon: const Icon(Icons.search, color: AppColors.muted)),
          ),
          ChipRow(children: [
            for (final (label, value) in _filters)
              AppChip(i.t(label), on: _query == value, onTap: () {
                _q.text = value;
                _search(value);
              }),
          ]),
          if (next != null)
            AppCard(
              dark: true,
              onTap: () => context.push('/booking/${next.id}'),
              child: Row(children: [
                DateTile(dow: i.dow(next.startsAt, next.shopTimezone), dom: i.dom(next.startsAt, next.shopTimezone)),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${i.t('Your next booking')} · ${i.time(next.startsAt, next.shopTimezone)}', style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 12)),
                    const SizedBox(height: 3),
                    Text(i.t('{service} with {barber}', {'service': next.serviceName, 'barber': next.barberName}), style: const TextStyle(color: AppColors.onInk, fontWeight: FontWeight.w600)),
                    const SizedBox(height: 3),
                    Text(next.shopName, style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 13)),
                  ]),
                ),
              ]),
            ),
          H2(_query.isNotEmpty ? i.t('Shops for "{query}"', {'query': _query}) : i.t('Shops near you')),
          if (_error != null) ErrorBox(_error!),
          if (_shops == null && _error == null) const Loading(),
          if (_shops != null && _shops!.isEmpty) EmptyBox(i.t('No shops match that yet.')),
          if (_shops != null)
            Column(children: [
              for (var k = 0; k < _shops!.length; k++) Padding(padding: const EdgeInsets.only(bottom: 10), child: ShopRow(shop: _shops![k], index: k)),
            ]),
        ],
      ),
    );
  }
}
