import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';

const _titles = {'confirmed': "You're booked", 'pending': 'Request sent', 'cancelled': 'Booking cancelled', 'declined': 'The shop declined', 'completed': 'Thanks for visiting', 'no_show': 'Missed appointment'};

class BookingScreen extends StatefulWidget {
  const BookingScreen({super.key, required this.id, this.payment});
  final String id;
  final String? payment;
  @override
  State<BookingScreen> createState() => _BookingState();
}

class _BookingState extends State<BookingScreen> with WidgetsBindingObserver {
  final _loader = GlobalKey<LoaderState<Map<String, dynamic>>>();
  final _comment = TextEditingController();
  int _rating = 5;
  bool _paying = false;
  String? _msg;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  /// Coming back from the payment page: fetch the new state.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _loader.currentState?.reload();
  }

  @override
  void didUpdateWidget(BookingScreen old) {
    super.didUpdateWidget(old);
    if (old.payment != widget.payment) _loader.currentState?.reload();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(),
        body: Loader<Map<String, dynamic>>(key: _loader, load: (api) => api.get('/api/v1/bookings/${widget.id}'), builder: _content),
      );

  Widget _content(BuildContext context, Map<String, dynamic> data, Future<void> Function() reload) {
    final app = context.app;
    final i = app.i18n;
    final b = Booking((data['booking'] as Map).cast<String, dynamic>());
    final policy = Policy((data['policy'] as Map).cast<String, dynamic>());
    final canChange = data['canChange'] as bool? ?? false;
    final pay = (data['payment'] as Map?)?.cast<String, dynamic>();
    final hold = (pay?['holdAmountCents'] as num?)?.toInt() ?? 0;
    final refunded = (pay?['refundedCents'] as num?)?.toInt() ?? 0;
    final canPayAhead = pay?['canPayAhead'] as bool? ?? false;
    final zone = b.shopTimezone;
    final awaiting = b.paymentStatus == 'awaiting' && b.active;
    final paid = b.paidCents;
    final payLine = paid >= b.priceCents && paid > 0
        ? i.t('Paid online: {paid}', {'paid': i.price(paid, b.currency)})
        : paid > 0
            ? i.t('{paid} paid online · {due} at the salon', {'paid': i.price(paid, b.currency), 'due': i.price(b.priceCents - paid, b.currency)})
            : awaiting && pay != null
                ? i.t('{now} now · {due} at the salon', {'now': i.price(hold, b.currency), 'due': i.price((b.priceCents - hold).clamp(0, b.priceCents), b.currency)})
                : i.t('{price} at the salon', {'price': i.price(b.priceCents, b.currency)});

    Future<void> startPayment() async {
      setState(() => _paying = true);
      try {
        final r = await app.api.post('/api/v1/bookings/${b.id}/pay', {'returnTo': 'app'});
        await launchUrl(Uri.parse(r['checkoutUrl'] as String), mode: LaunchMode.externalApplication);
      } catch (e) {
        if (context.mounted) await showError(context, i.t('Could not open the payment page'), e);
      } finally {
        if (mounted) setState(() => _paying = false);
      }
    }

    Future<void> cancel() async {
      if (!await confirmDialog(context, title: i.t('Cancel this booking?'), yes: i.t('Cancel booking'), no: i.t('Keep it'), destructive: true)) return;
      try {
        await app.api.post('/api/v1/bookings/${b.id}/cancel');
        await reload();
      } catch (e) {
        if (context.mounted) await showError(context, i.t('Could not cancel'), e);
      }
    }

    void bookAgain({bool reschedule = false}) => context.push(Uri(path: '/book/${b.shopSlug}', queryParameters: {'serviceId': b.serviceId, 'barberId': b.barberId, if (reschedule) 'rescheduleId': b.id}).toString());

    Widget row(String k, String v) => Padding(
          padding: const EdgeInsets.symmetric(vertical: 5),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            SizedBox(width: 76, child: Text(k, style: const TextStyle(color: AppColors.muted))),
            Expanded(child: Text(v, style: const TextStyle(color: AppColors.ink, fontWeight: FontWeight.w500))),
          ]),
        );

    return AppPage(onRefresh: reload, children: [
      Column(children: [
        H1(awaiting ? i.t('Finish paying to book') : i.t(_titles[b.status] ?? '')),
        const SizedBox(height: 8),
        if (!awaiting) StatusBadge(b.status),
        if (awaiting && b.holdExpiresAt != null) Muted(i.t("We're holding this time for you until {time}.", {'time': i.time(b.holdExpiresAt!, zone)}), small: true, center: true),
        if (widget.payment == 'failed' && awaiting) ...[const SizedBox(height: 8), ErrorBox(i.t('The payment did not go through. You have not been charged. Try again.'))],
        if (widget.payment == 'paid' && paid > 0) Muted(i.t('Payment received. Thank you!'), small: true, center: true),
        if (b.status == 'confirmed' && !awaiting) ...[const SizedBox(height: 6), Muted(i.t("We'll remind you 24 hours and 2 hours before."), small: true, center: true)],
        if (b.statusReason.isNotEmpty) Muted(i.t('Reason: {reason}', {'reason': b.statusReason}), small: true, center: true),
      ]),
      AppCard(
        padding: EdgeInsets.zero,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Container(
            color: AppColors.ink,
            padding: const EdgeInsets.all(16),
            child: Row(children: [
              DateTile(dow: i.dow(b.startsAt, zone), dom: i.dom(b.startsAt, zone)),
              const SizedBox(width: 12),
              Text('${i.time(b.startsAt, zone)} – ${i.time(b.endsAt, zone)}', style: const TextStyle(color: AppColors.onInk, fontSize: 20, fontWeight: FontWeight.w700)),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(children: [
              row(i.t('Service'), '${b.serviceName} · ${i.duration(b.durationMin)}'),
              row(i.t('Stylist'), b.barberName),
              InkWell(onTap: () => context.push('/shop/${b.shopSlug}'), child: row(i.t('Salon'), '${b.shopName}\n${b.shopAddress}')),
              row(i.t('Pay'), refunded > 0 ? '$payLine\n${i.t('{amount} refunded to you', {'amount': i.price(refunded, b.currency)})}' : payLine),
              if (b.notes.isNotEmpty) row(i.t('Notes'), b.notes),
            ]),
          ),
        ]),
      ),
      if (awaiting && pay != null) AppButton(i.t('Pay {amount}', {'amount': i.price(hold, b.currency)}), variant: ButtonVariant.primary, busy: _paying, onPressed: startPayment),
      if (canPayAhead) AppButton(i.t('Pay {amount} online now', {'amount': i.price(b.priceCents - paid, b.currency)}), variant: ButtonVariant.outline, busy: _paying, onPressed: startPayment),
      if (b.active)
        AppButton(i.t('Directions'), variant: ButtonVariant.outline, onPressed: () => launchUrl(Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeQueryComponent('${b.shopName}, ${b.shopAddress}')}'), mode: LaunchMode.externalApplication)),
      if (b.active && canChange && b.status == 'confirmed' && !awaiting) AppButton(i.t('Reschedule'), variant: ButtonVariant.outline, onPressed: () => bookAgain(reschedule: true)),
      if (b.active && canChange) AppButton(i.t('Cancel booking'), variant: ButtonVariant.danger, onPressed: cancel),
      if (b.active && !canChange) Muted(i.t("It's less than {n} hours before your booking. Call the shop to change it.", {'n': policy.cancelWindowHours}), small: true),
      if (b.status == 'completed' && !b.hasReview && _msg == null)
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            H2(i.t('How was it?')),
            const SizedBox(height: 8),
            Row(children: [
              for (var n = 1; n <= 5; n++)
                Semantics(
                  button: true,
                  label: i.tn('{n} stars', n),
                  child: InkWell(onTap: () => setState(() => _rating = n), child: Padding(padding: const EdgeInsets.all(4), child: Text('★', style: TextStyle(fontSize: 32, color: n <= _rating ? AppColors.ink : AppColors.line)))),
                ),
            ]),
            const SizedBox(height: 8),
            TextField(controller: _comment, maxLines: 3, decoration: InputDecoration(hintText: i.t('Anything to add?'))),
            const SizedBox(height: 12),
            AppButton(i.t('Post review'), onPressed: () async {
              try {
                await app.api.post('/api/v1/bookings/${b.id}/review', {'rating': _rating, 'comment': _comment.text});
                setState(() => _msg = i.t('Thanks for your review!'));
              } catch (e) {
                if (context.mounted) await showError(context, i.t('Could not post'), e);
              }
            }),
          ]),
        ),
      if (_msg != null) Muted(_msg!),
      if (!b.active) AppButton(i.t('Book again'), variant: ButtonVariant.primary, onPressed: bookAgain),
    ]);
  }
}
