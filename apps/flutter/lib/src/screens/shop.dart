import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';

class ShopScreen extends StatelessWidget {
  const ShopScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    return Loader<Storefront>(
      load: (api) async => Storefront(await api.get('/api/v1/shops/$slug')),
      builder: (context, d, reload) {
        Future<void> toggleSave() async {
          final app = AppScope.read(context);
          if (app.user == null) {
            context.push('/login');
            return;
          }
          await app.api.post('/api/v1/favorites/${d.shopId}');
          await reload();
        }

        void book([Map<String, String> q = const {}]) => context.push(Uri(path: '/book/${d.slug}', queryParameters: q.isEmpty ? null : q).toString());

        return Scaffold(
          appBar: AppBar(
            title: Text(d.name),
            actions: [
              Padding(
                padding: const EdgeInsetsDirectional.only(end: 12),
                child: AppButton(d.isFavorite ? i.t('Saved') : i.t('Save'), small: true, variant: ButtonVariant.outline, onPressed: toggleSave),
              ),
            ],
          ),
          body: AppPage(
            onRefresh: reload,
            footer: [AppButton(i.t('Book an appointment'), variant: ButtonVariant.primary, onPressed: book)],
            children: [
              AppCard(
                color: AppColors.accent,
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Tile(d.name, index: 1, size: 64),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(d.name, style: const TextStyle(color: AppColors.onInk, fontSize: 24, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        Text(d.rating != null ? '★ ${d.rating!.toStringAsFixed(1)} (${i.tn('{n} reviews', d.reviewCount)})' : i.t('New on Shortcut'), style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 13)),
                      ]),
                    ),
                  ]),
                  const SizedBox(height: 12),
                  InkWell(
                    onTap: () => launchUrl(Uri.parse('https://www.google.com/maps/search/?api=1&query=${Uri.encodeQueryComponent('${d.name}, ${d.addressLine}, ${d.city}')}'), mode: LaunchMode.externalApplication),
                    child: Text('${d.addressLine}, ${d.city} · ${i.tn('{n} barbers', d.barbers.length)}', style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 13)),
                  ),
                ]),
              ),
              H2(i.t('Services')),
              for (final s in d.services)
                AppCard(
                  child: Row(children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(s.name, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
                        const SizedBox(height: 2),
                        Muted('${i.duration(s.durationMin)} · ${i.price(s.priceCents, d.currency)}', small: true),
                      ]),
                    ),
                    AppButton(i.t('Book'), small: true, variant: ButtonVariant.outline, onPressed: () => book({'serviceId': s.id})),
                  ]),
                ),
              H2(i.t('Barbers')),
              Wrap(spacing: 14, runSpacing: 14, children: [
                for (var k = 0; k < d.barbers.length; k++)
                  InkWell(
                    onTap: () => book({'barberId': d.barbers[k].id}),
                    child: SizedBox(
                      width: 72,
                      child: Column(children: [
                        CircleAvatar(
                          radius: 28,
                          backgroundColor: k == 0 ? AppColors.ink : AppColors.line,
                          child: Text(initials(d.barbers[k].displayName), style: TextStyle(color: k == 0 ? AppColors.onInk : AppColors.ink, fontWeight: FontWeight.w600, fontSize: 17)),
                        ),
                        const SizedBox(height: 6),
                        Text(d.barbers[k].displayName, textAlign: TextAlign.center, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w500, color: AppColors.ink)),
                      ]),
                    ),
                  ),
              ]),
              if (d.reviews.isNotEmpty) H2(i.t('Reviews')),
              for (final r in d.reviews.take(5))
                AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${'★' * ((r['rating'] as num?)?.toInt() ?? 0)} ${r['clientName'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
                    const SizedBox(height: 4),
                    Text('${r['comment'] ?? ''}', style: const TextStyle(color: AppColors.ink)),
                  ]),
                ),
              H2(i.t('Hours')),
              AppCard(
                child: Column(children: [
                  for (var wd = 1; wd <= 7; wd++)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 3),
                      child: Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                        Muted(i.weekday(wd, short: true)),
                        Text(() {
                          final h = d.hours.where((x) => x['weekday'] == wd).firstOrNull;
                          return h == null ? i.t('Closed') : '${i.clock((h['open'] as num).toInt())} – ${i.clock((h['close'] as num).toInt())}';
                        }(), style: const TextStyle(color: AppColors.ink)),
                      ]),
                    ),
                ]),
              ),
              if (d.description.isNotEmpty) Muted(d.description),
            ],
          ),
        );
      },
    );
  }
}
