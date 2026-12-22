import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';

/// A barber's or manager's day at a glance, with quick actions.
class ShopModeScreen extends StatefulWidget {
  const ShopModeScreen({super.key, required this.shopId});
  final String shopId;
  @override
  State<ShopModeScreen> createState() => _ShopModeState();
}

class _ShopModeState extends State<ShopModeScreen> {
  String? _zone, _error;
  int _offset = 0;
  List<Booking>? _day, _pending;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final app = AppScope.read(context);
    try {
      _zone ??= ((await app.api.get('/api/v1/vendor/shops/${widget.shopId}'))['shop'] as Map)['timezone'] as String;
      final start = app.i18n.today(_zone!).add(Duration(days: _offset));
      final from = start.toUtc().toIso8601String(), to = start.add(const Duration(days: 1)).toUtc().toIso8601String();
      final q = Uri(queryParameters: {'from': from, 'to': to}).query;
      final day = Booking.list((await app.api.get('/api/v1/vendor/shops/${widget.shopId}/bookings?$q'))['bookings']);
      final pending = Booking.list((await app.api.get('/api/v1/vendor/shops/${widget.shopId}/bookings?pending=1'))['bookings']);
      if (mounted) setState(() { _day = day; _pending = pending; _error = null; });
    } on ApiError catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
  }

  Future<void> _act(String id, String action) async {
    final app = AppScope.read(context);
    try {
      await app.api.post('/api/v1/vendor/bookings/$id/action', {'action': action});
      await _load();
    } catch (e) {
      if (mounted) await showError(context, app.i18n.t('Could not update'), e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final i = app.i18n;
    final m = app.memberships.where((x) => x.shopId == widget.shopId).firstOrNull;
    final zone = _zone ?? 'Africa/Cairo';
    final bookings = (_day ?? const <Booking>[]).where((b) => b.status != 'cancelled' && b.status != 'declined').toList();
    final dayStart = i.today(zone).add(Duration(days: _offset));
    Widget pair(Widget a, Widget b) => Row(children: [Expanded(child: a), const SizedBox(width: 8), Expanded(child: b)]);

    return Scaffold(
      appBar: AppBar(title: Text(m?.shopName ?? i.t('Salon'))),
      body: AppPage(onRefresh: _load, children: [
        if (_error != null) ErrorBox(_error!),
        if (_pending?.isNotEmpty ?? false)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              H2(i.t('Waiting for approval')),
              for (final b in _pending!) ...[
                const SizedBox(height: 10),
                Text.rich(TextSpan(style: const TextStyle(color: AppColors.ink), children: [
                  TextSpan(text: b.clientName.isEmpty ? i.t('Client') : b.clientName, style: const TextStyle(fontWeight: FontWeight.w600)),
                  TextSpan(text: ' · ${b.serviceName}'),
                ])),
                Muted(i.t('{when} with {barber}', {'when': i.dayTime(b.startsAt, zone), 'barber': b.barberName}), small: true),
                const SizedBox(height: 6),
                pair(AppButton(i.t('Accept'), small: true, onPressed: () => _act(b.id, 'accept')), AppButton(i.t('Decline'), small: true, variant: ButtonVariant.outline, onPressed: () => _act(b.id, 'decline'))),
              ],
            ]),
          ),
        Row(children: [
          IconButton(tooltip: i.t('Previous day'), onPressed: () => setState(() {
            _offset--;
            _load();
          }), icon: const Icon(Icons.chevron_left)),
          Expanded(child: Center(child: H2(_offset == 0 ? i.t('Today') : i.dayOf(dayStart)))),
          IconButton(tooltip: i.t('Next day'), onPressed: () => setState(() {
            _offset++;
            _load();
          }), icon: const Icon(Icons.chevron_right)),
        ]),
        if (_day == null && _error == null) const Loading(),
        if (_day != null && bookings.isEmpty) EmptyBox(i.t('No bookings this day.')),
        for (final b in bookings)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                Expanded(child: Text('${i.time(b.startsAt, zone)} · ${b.clientName.isEmpty ? i.t('Client') : b.clientName}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16, color: AppColors.ink))),
                StatusBadge(b.status),
              ]),
              const SizedBox(height: 6),
              Muted('${i.t('{service} with {barber}', {'service': b.serviceName, 'barber': b.barberName})} · ${i.price(b.priceCents, b.currency)} · ${i.t(b.source.replaceAll('_', '-'))}', small: true),
              if (b.notes.isNotEmpty) Muted('“${b.notes}”', small: true),
              if (b.status == 'confirmed' && DateTime.parse(b.startsAt).isBefore(DateTime.now())) ...[
                const SizedBox(height: 8),
                pair(AppButton(i.t('Done'), small: true, onPressed: () => _act(b.id, 'complete')), AppButton(i.t('No-show'), small: true, variant: ButtonVariant.outline, onPressed: () => _act(b.id, 'no_show'))),
              ],
            ]),
          ),
        Muted(i.t('Signed in as {role}. Manage services, staff and hours on the web dashboard.', {'role': i.t(m?.role ?? '')}), small: true),
      ]),
    );
  }
}
