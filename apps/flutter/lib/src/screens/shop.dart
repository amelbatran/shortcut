import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'map.dart';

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
              if (d.coverUrl != null)
                ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: AspectRatio(aspectRatio: 16 / 9, child: NetImage(d.coverUrl, fallback: const ColoredBox(color: AppColors.lineSoft))),
                ),
              AppCard(
                color: AppColors.accent,
                padding: const EdgeInsets.all(16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Tile(d.name, index: 1, size: 64, imageUrl: d.logoUrl),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(d.name, style: const TextStyle(color: AppColors.onInk, fontSize: 24, fontWeight: FontWeight.w700)),
                        const SizedBox(height: 4),
                        if (d.rating == null)
                          Text(i.t('New on Shortcut'), style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 13))
                        else
                          Semantics(
                            button: true,
                            child: InkWell(
                              borderRadius: BorderRadius.circular(99),
                              onTap: () => _showReviews(context, d),
                              child: Container(
                                margin: const EdgeInsets.only(top: 2),
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                                decoration: BoxDecoration(color: AppColors.onInk.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(99)),
                                child: Row(mainAxisSize: MainAxisSize.min, children: [
                                  Text('★ ${d.rating!.toStringAsFixed(1)}', style: const TextStyle(color: AppColors.onInk, fontSize: 13, fontWeight: FontWeight.w700)),
                                  const SizedBox(width: 6),
                                  Text(i.tn('{n} reviews', d.reviewCount), style: const TextStyle(color: AppColors.onInk, fontSize: 13, decoration: TextDecoration.underline, decorationColor: AppColors.onInk)),
                                  const Icon(Icons.chevron_right, size: 16, color: AppColors.onInk),
                                ]),
                              ),
                            ),
                          ),
                      ]),
                    ),
                  ]),
                  const SizedBox(height: 12),
                  Text('${d.addressLine}, ${d.city} · ${i.tn('{n} stylists', d.barbers.length)}', style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 13)),
                ]),
              ),
              if (d.description.isNotEmpty || d.latitude != null) H2(i.t('About')),
              if (d.description.isNotEmpty) Text(d.description, style: const TextStyle(color: AppColors.ink, fontSize: 15, height: 1.45)),
              if (d.latitude != null && d.longitude != null)
                Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  MapThumbnail(
                    lat: d.latitude!,
                    lng: d.longitude!,
                    label: d.name,
                    onTap: () => showLocationChoices(context, slug: d.slug, name: d.name, lat: d.latitude!, lng: d.longitude!),
                  ),
                  const SizedBox(height: 6),
                  Muted('${d.addressLine}, ${d.city}', small: true),
                ]),
              H2(i.t('Services')),
              _ServiceGrid(services: d.services, currency: d.currency, onBook: (id) => book({'serviceId': id})),
              H2(i.t('Team')),
              SizedBox(
                height: 168,
                child: ListView.separated(
                  scrollDirection: Axis.horizontal,
                  clipBehavior: Clip.none,
                  itemCount: d.barbers.length,
                  separatorBuilder: (_, _) => const SizedBox(width: 12),
                  itemBuilder: (context, k) => _BarberCard(
                    name: d.barbers[k].displayName,
                    services: d.barbers[k].serviceIds.length,
                    index: k,
                    onTap: () => book({'barberId': d.barbers[k].id}),
                  ),
                ),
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
            ],
          ),
        );
      },
    );
  }
}

/// One barber or stylist in the shop's carousel.
class _BarberCard extends StatelessWidget {
  const _BarberCard({required this.name, required this.services, required this.index, required this.onTap});
  final String name;
  final int services, index;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    const bgs = [AppColors.ink, AppColors.brand, AppColors.mint];
    return Semantics(
      button: true,
      label: i.t('Book with {barber}', {'barber': name}),
      excludeSemantics: true,
      child: SizedBox(
        width: 132,
        child: Material(
          color: AppColors.surface,
          clipBehavior: Clip.antiAlias,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: AppColors.line)),
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(10, 14, 10, 12),
              child: Column(children: [
                CircleAvatar(
                  radius: 30,
                  backgroundColor: bgs[index % 3],
                  child: Text(initials(name), style: TextStyle(color: index % 3 == 0 ? AppColors.onInk : AppColors.ink, fontWeight: FontWeight.w700, fontSize: 18)),
                ),
                const SizedBox(height: 8),
                Text(name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: AppColors.ink)),
                const SizedBox(height: 2),
                Text(i.tn('{n} services', services), maxLines: 1, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                const Spacer(),
                Text(i.t('Book'), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.accentText)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// The shop's reviews, opened from its star rating.
void _showReviews(BuildContext context, Storefront d) {
  final i = context.i18n;
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    backgroundColor: AppColors.ground,
    builder: (context) => DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.6,
      maxChildSize: 0.92,
      builder: (context, scroll) => ListView(
        controller: scroll,
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
        children: [
          Text('★ ${d.rating?.toStringAsFixed(1) ?? ''}', style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: AppColors.ink)),
          Muted(i.tn('{n} reviews', d.reviewCount)),
          const SizedBox(height: 16),
          if (d.reviews.isEmpty) EmptyBox(i.t('No reviews yet.')),
          for (final r in d.reviews)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${'★' * ((r['rating'] as num?)?.toInt() ?? 0)} ${r['clientName'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink)),
                  if ('${r['comment'] ?? ''}'.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text('${r['comment']}', style: const TextStyle(color: AppColors.ink)),
                  ],
                ]),
              ),
            ),
        ],
      ),
    ),
  );
}

/// Services as picture cards, three to a row on a phone held upright.
class _ServiceGrid extends StatelessWidget {
  const _ServiceGrid({required this.services, required this.currency, required this.onBook});
  final List<Service> services;
  final String currency;
  final ValueChanged<String> onBook;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, c) {
      const gap = 10.0;
      final cols = (c.maxWidth / 125).floor().clamp(3, 6);
      final rows = <Widget>[];
      for (var r = 0; r < services.length; r += cols) {
        rows.add(Padding(
          padding: EdgeInsets.only(bottom: r + cols < services.length ? gap : 0),
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              for (var k = r; k < r + cols; k++) ...[
                if (k > r) const SizedBox(width: gap),
                Expanded(child: k < services.length ? _ServiceCard(s: services[k], index: k, currency: currency, onTap: () => onBook(services[k].id)) : const SizedBox()),
              ],
            ]),
          ),
        ));
      }
      return Column(children: rows);
    });
  }
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({required this.s, required this.index, required this.currency, required this.onTap});
  final Service s;
  final int index;
  final String currency;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    const bgs = [AppColors.lineSoft, AppColors.accentSoft, AppColors.okSoft];
    return Semantics(
      button: true,
      label: '${s.name}, ${i.duration(s.durationMin)}, ${i.price(s.priceCents, currency)}. ${i.t('Book')}',
      excludeSemantics: true,
      child: Material(
        color: AppColors.surface,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: AppColors.line)),
        child: InkWell(
          onTap: onTap,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            AspectRatio(
              aspectRatio: 1,
              child: NetImage(
                s.imageUrl,
                fallback: ColoredBox(color: bgs[index % 3], child: const Center(child: Icon(Icons.content_cut, color: AppColors.muted, size: 26))),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(8, 7, 8, 8),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(s.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13, height: 1.2, color: AppColors.ink)),
                const SizedBox(height: 3),
                Text(i.duration(s.durationMin), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11, color: AppColors.muted)),
                const SizedBox(height: 2),
                Text(i.price(s.priceCents, currency), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.accentText)),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}
