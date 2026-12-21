import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'shop_row.dart';

/// Shown on tabs that need an account.
class SignInPrompt extends StatelessWidget {
  const SignInPrompt(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => AppPage(children: [EmptyBox(text), AppButton(context.t('Sign in'), onPressed: () => context.push('/login'))]);
}

class BookingsScreen extends StatelessWidget {
  const BookingsScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final i = app.i18n;
    if (app.user == null) return SignInPrompt(i.t('Sign in to see your bookings.'));
    return Loader<Map<String, dynamic>>(
      key: ValueKey(app.user!.id),
      load: (api) => api.get('/api/v1/bookings'),
      builder: (context, data, reload) {
        final upcoming = Booking.list(data['upcoming']), past = Booking.list(data['past']);
        return AppPage(onRefresh: reload, children: [
          H2(i.t('Upcoming')),
          if (upcoming.isEmpty) EmptyBox(i.t('Nothing booked yet.')),
          for (final b in upcoming) BookingRow(b),
          if (past.isNotEmpty) H2(i.t('Past')),
          for (final b in past) BookingRow(b),
        ]);
      },
    );
  }
}

class BookingRow extends StatelessWidget {
  const BookingRow(this.b, {super.key});
  final Booking b;
  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    return AppCard(
      onTap: () => context.push('/booking/${b.id}'),
      child: Row(children: [
        DateTile(dow: i.dow(b.startsAt, b.shopTimezone), dom: i.dom(b.startsAt, b.shopTimezone), dim: !b.active),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(i.t('{service} with {barber}', {'service': b.serviceName, 'barber': b.barberName}), style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
            const SizedBox(height: 3),
            Muted('${b.shopName} · ${i.time(b.startsAt, b.shopTimezone)}', small: true),
            const SizedBox(height: 4),
            StatusBadge(b.status),
          ]),
        ),
        Text(i.price(b.priceCents, b.currency), style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
      ]),
    );
  }
}

class SavedScreen extends StatelessWidget {
  const SavedScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final i = app.i18n;
    if (app.user == null) return SignInPrompt(i.t('Sign in to save your favourite shops.'));
    return Loader<List<ShopCard>>(
      key: ValueKey(app.user!.id),
      load: (api) async => ShopCard.list((await api.get('/api/v1/favorites'))['shops']),
      builder: (context, shops, reload) => AppPage(onRefresh: reload, gap: 10, children: [
        if (shops.isEmpty) EmptyBox(i.t('Tap the heart on a shop to save it here.')),
        for (var k = 0; k < shops.length; k++) ShopRow(shop: shops[k], index: k),
      ]),
    );
  }
}
