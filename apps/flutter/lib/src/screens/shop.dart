import 'package:flutter/services.dart';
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

        void book([Map<String, String> q = const {}]) => context.push(
          Uri(
            path: '/book/${d.slug}',
            queryParameters: q.isEmpty ? null : q,
          ).toString(),
        );

        return Scaffold(
          body: AnnotatedRegion<SystemUiOverlayStyle>(
            value: SystemUiOverlayStyle.light,
            child: AppPage(
              onRefresh: reload,
              footer: [
                AppButton(
                  i.t('Book an appointment'),
                  variant: ButtonVariant.primary,
                  onPressed: book,
                ),
              ],
              hero: _Hero(
                d: d,
                onSave: toggleSave,
                onReviews: () => _showReviews(context, d),
              ),
              children: [
                if (d.description.isNotEmpty || d.latitude != null)
                  H2(i.t('About')),
                if (d.description.isNotEmpty)
                  Text(
                    d.description,
                    style: const TextStyle(
                      color: AppColors.ink,
                      fontSize: 15,
                      height: 1.45,
                    ),
                  ),
                if (d.latitude != null && d.longitude != null)
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      MapThumbnail(
                        lat: d.latitude!,
                        lng: d.longitude!,
                        label: d.name,
                        onTap: () => showLocationChoices(
                          context,
                          slug: d.slug,
                          name: d.name,
                          lat: d.latitude!,
                          lng: d.longitude!,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Muted('${d.addressLine}, ${d.city}', small: true),
                    ],
                  ),
                H2(i.t('Services')),
                _ServiceGrid(
                  services: d.services,
                  currency: d.currency,
                  onBook: (id) => book({'serviceId': id}),
                ),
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
                  child: Column(
                    children: [
                      for (var wd = 1; wd <= 7; wd++)
                        Padding(
                          padding: const EdgeInsets.symmetric(vertical: 3),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Muted(i.weekday(wd, short: true)),
                              Text(() {
                                final h = d.hours
                                    .where((x) => x['weekday'] == wd)
                                    .firstOrNull;
                                return h == null
                                    ? i.t('Closed')
                                    : '${i.clock((h['open'] as num).toInt())} – ${i.clock((h['close'] as num).toInt())}';
                              }(), style: const TextStyle(color: AppColors.ink)),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

/// One barber or stylist in the shop's carousel.
class _BarberCard extends StatelessWidget {
  const _BarberCard({
    required this.name,
    required this.services,
    required this.index,
    required this.onTap,
  });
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
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: AppColors.line),
          ),
          child: InkWell(
            onTap: onTap,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(10, 14, 10, 12),
              child: Column(
                children: [
                  CircleAvatar(
                    radius: 30,
                    backgroundColor: bgs[index % 3],
                    child: Text(
                      initials(name),
                      style: TextStyle(
                        color: index % 3 == 0 ? AppColors.onInk : AppColors.ink,
                        fontWeight: FontWeight.w700,
                        fontSize: 18,
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w600,
                      color: AppColors.ink,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    i.tn('{n} services', services),
                    maxLines: 1,
                    style: const TextStyle(
                      fontSize: 12,
                      color: AppColors.muted,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    i.t('Book'),
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: AppColors.accentText,
                    ),
                  ),
                ],
              ),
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
          Text(
            '★ ${d.rating?.toStringAsFixed(1) ?? ''}',
            style: const TextStyle(
              fontSize: 28,
              fontWeight: FontWeight.w800,
              color: AppColors.ink,
            ),
          ),
          Muted(i.tn('{n} reviews', d.reviewCount)),
          const SizedBox(height: 16),
          if (d.reviews.isEmpty) EmptyBox(i.t('No reviews yet.')),
          for (final r in d.reviews)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      '${'★' * ((r['rating'] as num?)?.toInt() ?? 0)} ${r['clientName'] ?? ''}',
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        color: AppColors.ink,
                      ),
                    ),
                    if ('${r['comment'] ?? ''}'.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        '${r['comment']}',
                        style: const TextStyle(color: AppColors.ink),
                      ),
                    ],
                  ],
                ),
              ),
            ),
        ],
      ),
    ),
  );
}

/// Services as picture cards, three to a row on a phone held upright.
class _ServiceGrid extends StatelessWidget {
  const _ServiceGrid({
    required this.services,
    required this.currency,
    required this.onBook,
  });
  final List<Service> services;
  final String currency;
  final ValueChanged<String> onBook;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, c) {
        const gap = 10.0;
        final cols = (c.maxWidth / 125).floor().clamp(3, 6);
        final rows = <Widget>[];
        for (var r = 0; r < services.length; r += cols) {
          rows.add(
            Padding(
              padding: EdgeInsets.only(
                bottom: r + cols < services.length ? gap : 0,
              ),
              child: IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var k = r; k < r + cols; k++) ...[
                      if (k > r) const SizedBox(width: gap),
                      Expanded(
                        child: k < services.length
                            ? _ServiceCard(
                                s: services[k],
                                index: k,
                                currency: currency,
                                onTap: () => onBook(services[k].id),
                              )
                            : const SizedBox(),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          );
        }
        return Column(children: rows);
      },
    );
  }
}

class _ServiceCard extends StatelessWidget {
  const _ServiceCard({
    required this.s,
    required this.index,
    required this.currency,
    required this.onTap,
  });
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
      label:
          '${s.name}, ${i.duration(s.durationMin)}, ${i.price(s.priceCents, currency)}. ${i.t('Book')}',
      excludeSemantics: true,
      child: Material(
        color: AppColors.surface,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: AppColors.line),
        ),
        child: InkWell(
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              AspectRatio(
                aspectRatio: 1,
                child: NetImage(
                  s.imageUrl,
                  fallback: ColoredBox(
                    color: bgs[index % 3],
                    child: const Center(
                      child: Icon(
                        Icons.content_cut,
                        color: AppColors.muted,
                        size: 26,
                      ),
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(8, 7, 8, 8),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      s.name,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontWeight: FontWeight.w600,
                        fontSize: 13,
                        height: 1.2,
                        color: AppColors.ink,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      i.duration(s.durationMin),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 11,
                        color: AppColors.muted,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      i.price(s.priceCents, currency),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: AppColors.accentText,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// The top of a salon page: the cover from edge to edge, back and save over it,
/// then the logo, name and rating just under it.
class _Hero extends StatelessWidget {
  const _Hero({required this.d, required this.onSave, required this.onReviews});
  final Storefront d;
  final Future<void> Function() onSave;
  final VoidCallback onReviews;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final top = MediaQuery.paddingOf(context).top;
    const logo = 84.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Stack(
          clipBehavior: Clip.none,
          children: [
            SizedBox(
              height: 220 + top,
              width: double.infinity,
              child: NetImage(
                d.coverUrl,
                fallback: const DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [AppColors.accent, AppColors.ink],
                    ),
                  ),
                ),
              ),
            ),
            // Keeps the status bar and buttons readable on light photos.
            Positioned(
              top: 0,
              left: 0,
              right: 0,
              height: top + 72,
              child: const IgnorePointer(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [Color(0x66000000), Color(0x00000000)],
                    ),
                  ),
                ),
              ),
            ),
            Positioned(
              top: top + 8,
              left: 12,
              right: 12,
              child: Row(
                children: [
                  _GlassButton(
                    icon: Directionality.of(context) == TextDirection.rtl
                        ? Icons.arrow_forward
                        : Icons.arrow_back,
                    label: MaterialLocalizations.of(context).backButtonTooltip,
                    onTap: () =>
                        context.canPop() ? context.pop() : context.go('/'),
                  ),
                  const Spacer(),
                  _GlassButton(
                    icon: d.isFavorite ? Icons.favorite : Icons.favorite_border,
                    label: d.isFavorite ? i.t('Saved') : i.t('Save'),
                    selected: d.isFavorite,
                    onTap: onSave,
                  ),
                ],
              ),
            ),
            PositionedDirectional(
              start: 20,
              bottom: -logo / 2,
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(logo / 4.5 + 3),
                  border: Border.all(color: AppColors.ground, width: 3),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x22000000),
                      blurRadius: 10,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                child: Tile(d.name, index: 1, size: logo, imageUrl: d.logoUrl),
              ),
            ),
          ],
        ),
        const SizedBox(height: logo / 2 + 12),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(
                header: true,
                child: Text(
                  d.name,
                  style: const TextStyle(
                    color: AppColors.ink,
                    fontSize: 26,
                    fontWeight: FontWeight.w800,
                    height: 1.15,
                  ),
                ),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (d.rating == null)
                    Text(
                      i.t('New on Shortcut'),
                      style: const TextStyle(
                        color: AppColors.muted,
                        fontSize: 13,
                      ),
                    )
                  else
                    Semantics(
                      button: true,
                      child: InkWell(
                        borderRadius: BorderRadius.circular(99),
                        onTap: onReviews,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 5,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.accentSoft,
                            borderRadius: BorderRadius.circular(99),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                '★ ${d.rating!.toStringAsFixed(1)}',
                                style: const TextStyle(
                                  color: AppColors.accentText,
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                i.tn('{n} reviews', d.reviewCount),
                                style: const TextStyle(
                                  color: AppColors.accentText,
                                  fontSize: 13,
                                  decoration: TextDecoration.underline,
                                  decorationColor: AppColors.accentText,
                                ),
                              ),
                              const Icon(
                                Icons.chevron_right,
                                size: 16,
                                color: AppColors.accentText,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  Text(
                    '${d.city} · ${i.tn('{n} stylists', d.barbers.length)}',
                    style: const TextStyle(
                      color: AppColors.muted,
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// A round button that sits on a photo.
class _GlassButton extends StatelessWidget {
  const _GlassButton({
    required this.icon,
    required this.label,
    required this.onTap,
    this.selected = false,
  });
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final bool selected;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: selected,
    label: label,
    excludeSemantics: true,
    child: Material(
      color: AppColors.surface.withValues(alpha: 0.92),
      shape: const CircleBorder(),
      elevation: 1,
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: onTap,
        child: SizedBox.square(
          dimension: 44,
          child: Icon(
            icon,
            size: 22,
            color: selected ? AppColors.accent : AppColors.ink,
          ),
        ),
      ),
    ),
  );
}
