import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';

const _any = 'any';

class BookScreen extends StatelessWidget {
  const BookScreen({super.key, required this.slug, this.serviceId, this.barberId, this.rescheduleId});
  final String slug;
  final String? serviceId, barberId, rescheduleId;

  @override
  Widget build(BuildContext context) => Loader<Storefront>(
        load: (api) async => Storefront(await api.get('/api/v1/shops/$slug')),
        builder: (context, d, _) => _Picker(shop: d, serviceId: serviceId, barberId: barberId, rescheduleId: rescheduleId),
      );
}

class _Picker extends StatefulWidget {
  const _Picker({required this.shop, this.serviceId, this.barberId, this.rescheduleId});
  final Storefront shop;
  final String? serviceId, barberId, rescheduleId;
  @override
  State<_Picker> createState() => _PickerState();
}

class _PickerState extends State<_Picker> {
  late String _serviceId;
  late String _barberId;
  late DateTime _date;
  List<({String startsAt, String endsAt})>? _slots;
  String? _picked;
  String? _error;
  bool _busy = false, _payOnline = false;
  final _notes = TextEditingController();
  int _loadSeq = 0;

  Storefront get d => widget.shop;

  @override
  void initState() {
    super.initState();
    final forBarber = d.barbers.where((b) => b.id == widget.barberId).firstOrNull;
    _serviceId = widget.serviceId ?? d.services.where((s) => forBarber == null || forBarber.serviceIds.contains(s.id)).firstOrNull?.id ?? '';
    _barberId = widget.barberId ?? _any;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _date = AppScope.read(context).i18n.today(d.timezone);
      _loadSlots();
    });
    _date = DateTime.now();
  }

  String _iso(DateTime x) => '${x.year.toString().padLeft(4, '0')}-${x.month.toString().padLeft(2, '0')}-${x.day.toString().padLeft(2, '0')}';

  Future<void> _loadSlots() async {
    if (_serviceId.isEmpty) return;
    final seq = ++_loadSeq;
    setState(() { _slots = null; _picked = null; });
    final q = {'serviceId': _serviceId, 'date': _iso(_date), if (_barberId != _any) 'barberId': _barberId, if (widget.rescheduleId != null) 'excludeBookingId': widget.rescheduleId!};
    final app = AppScope.read(context);
    try {
      final r = await app.api.get('/api/v1/shops/${d.shopId}/availability?${Uri(queryParameters: q).query}');
      final slots = ((r['slots'] as List?) ?? const []).map((e) => (startsAt: e['startsAt'] as String, endsAt: e['endsAt'] as String)).toList();
      if (mounted && seq == _loadSeq) setState(() => _slots = slots);
    } on ApiError catch (e) {
      if (mounted && seq == _loadSeq) setState(() { _slots = const []; _error = e.message; });
    }
  }

  Future<void> _confirm() async {
    final app = AppScope.read(context);
    if (app.user == null) {
      context.push('/login');
      return;
    }
    if (_picked == null) return;
    setState(() { _busy = true; _error = null; });
    try {
      final body = {'startsAt': _picked, if (_barberId != _any) 'barberId': _barberId};
      final r = widget.rescheduleId != null
          ? await app.api.post('/api/v1/bookings/${widget.rescheduleId}/reschedule', body)
          : await app.api.post('/api/v1/bookings', {...body, 'shopId': d.shopId, 'serviceId': _serviceId, 'notes': _notes.text, 'payOnline': _payOnline});
      final b = Booking((r['booking'] as Map).cast<String, dynamic>());
      if (!mounted) return;
      context.pushReplacement('/booking/${b.id}');
      // The payment page opens in the browser and comes back to shortcut://booking/<id>.
      if (b.checkoutUrl != null) await launchUrl(Uri.parse(b.checkoutUrl!), mode: LaunchMode.externalApplication);
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
      if (e.code == 'slot_taken') _loadSlots();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final i = app.i18n;
    final service = d.services.where((s) => s.id == _serviceId).firstOrNull;
    final barbers = d.barbers.where((b) => b.serviceIds.contains(_serviceId)).toList();
    final today = i.today(d.timezone);
    final days = [for (var k = 0; k < d.policy.bookingWindowDays.clamp(1, 21); k++) DateTime(today.year, today.month, today.day + k)];
    final payMode = widget.rescheduleId != null || !d.onlinePayments ? 'off' : d.policy.onlinePayment;
    final payNow = service != null && payMode != 'off' ? requiredOnlineCents(service.priceCents, payMode, d.policy.depositPercent) : 0;
    final payNote = switch (payMode) {
      'full' => i.t('Pay online to book'),
      'deposit' => i.t('Pay {amount} now to hold your time, the rest at the salon', {'amount': i.price(payNow, d.currency)}),
      'optional' when _payOnline => null,
      _ => i.t('Pay at the salon'),
    };
    final title = app.user == null
        ? i.t('Sign in to book')
        : widget.rescheduleId != null
            ? i.t('Move booking')
            : payNow > 0
                ? i.t('Continue to payment · {amount}', {'amount': i.price(payNow, d.currency)})
                : d.policy.autoConfirm
                    ? i.t('Confirm booking')
                    : i.t('Request booking');
    final summary = [
      if (service != null) '\u2068${service.name}\u2069 · ${i.duration(service.durationMin)}',
      if (_picked != null) i.dayTime(_picked!, d.timezone),
    ].join(' · ');

    return Scaffold(
      appBar: AppBar(title: Text(widget.rescheduleId != null ? i.t('Move booking') : d.name)),
      body: AppPage(
        footer: [
          if (_error != null) ErrorBox(_error!),
          Row(children: [
            Expanded(child: Muted(summary, small: true)),
            if (service != null) Text(i.price(service.priceCents, d.currency), style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
          ]),
          AppButton(title, variant: ButtonVariant.primary, busy: _busy, onPressed: _picked == null && app.user != null ? null : _confirm),
        ],
        children: [
          if (widget.rescheduleId == null) ...[
            Eyebrow(i.t('Service')),
            ChipRow(children: [
              for (final s in d.services)
                AppChip('\u2068${s.name}\u2069 · ${i.price(s.priceCents, d.currency)}', on: s.id == _serviceId, onTap: () {
                  setState(() => _serviceId = s.id);
                  _loadSlots();
                }),
            ]),
          ],
          Eyebrow(i.t('Stylist')),
          ChipRow(children: [
            AppChip(i.t('Any available'), on: _barberId == _any, onTap: () {
              setState(() => _barberId = _any);
              _loadSlots();
            }),
            for (final b in barbers)
              AppChip(b.displayName, on: b.id == _barberId, onTap: () {
                setState(() => _barberId = b.id);
                _loadSlots();
              }),
          ]),
          Eyebrow(i.t('Date')),
          ChipRow(gap: 6, children: [
            for (final day in days)
              Builder(builder: (_) {
                final on = _iso(day) == _iso(_date);
                return Semantics(
                  button: true,
                  selected: on,
                  label: i.dayMonthOf(day),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(12),
                    onTap: () {
                      setState(() => _date = day);
                      _loadSlots();
                    },
                    child: Container(
                      width: 52,
                      height: 64,
                      decoration: BoxDecoration(color: on ? AppColors.ink : AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: on ? AppColors.ink : AppColors.line)),
                      child: ExcludeSemantics(
                        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                          Text(i.weekdayShortOf(day), maxLines: 1, overflow: TextOverflow.fade, softWrap: false, style: TextStyle(fontSize: 10, color: on ? AppColors.onInk : AppColors.ink)),
                          Text('${day.day}', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: on ? AppColors.onInk : AppColors.ink)),
                        ]),
                      ),
                    ),
                  ),
                );
              }),
          ]),
          Eyebrow(i.t('Available times')),
          if (_slots == null)
            const Loading()
          else if (_slots!.isEmpty)
            EmptyBox(i.t('No free times on this day. Try another day.'))
          else
            LayoutBuilder(builder: (context, c) {
              final w = (c.maxWidth - 16) / 3;
              return Wrap(spacing: 8, runSpacing: 8, children: [
                for (final s in _slots!)
                  Builder(builder: (_) {
                    final on = _picked == s.startsAt;
                    return Semantics(
                      button: true,
                      selected: on,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => setState(() => _picked = s.startsAt),
                        child: Container(
                          width: w,
                          height: 44,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(color: on ? AppColors.accent : AppColors.surface, borderRadius: BorderRadius.circular(12), border: Border.all(color: on ? AppColors.accent : AppColors.line)),
                          child: Text(i.time(s.startsAt, d.timezone), style: TextStyle(color: on ? AppColors.onInk : AppColors.ink, fontWeight: FontWeight.w500)),
                        ),
                      ),
                    );
                  }),
              ]);
            }),
          if (widget.rescheduleId == null) Field(label: i.t('Notes for your stylist'), controller: _notes, hint: i.t('Optional'), maxLines: 4),
          if (payMode == 'optional' && service != null)
            Row(children: [
              Switch(value: _payOnline, onChanged: (v) => setState(() => _payOnline = v)),
              const SizedBox(width: 10),
              Expanded(child: Text(i.t('Pay {amount} online now (card or wallet)', {'amount': i.price(service.priceCents, d.currency)}), style: const TextStyle(color: AppColors.ink))),
            ]),
          Muted('${i.t('Free cancellation up to {n} hours before', {'n': d.policy.cancelWindowHours})}${payNote != null ? ' · $payNote' : ''}', small: true),
        ],
      ),
    );
  }
}
