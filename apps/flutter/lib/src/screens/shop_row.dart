import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';

class ShopRow extends StatelessWidget {
  const ShopRow({super.key, required this.shop, required this.index});
  final ShopCard shop;
  final int index;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final next = shop.nextFreeAt;
    final where = shop.distanceKm != null ? '${shop.distanceKm!.toStringAsFixed(shop.distanceKm! < 10 ? 1 : 0)} ${i.isAr ? 'كم' : 'km'}' : shop.city;
    String nextText() {
      if (next == null) return i.t('No free times this week');
      final at = i.at(next, shop.timezone), today = i.today(shop.timezone);
      final isToday = at.year == today.year && at.month == today.month && at.day == today.day;
      return i.t('Next free: {when}', {'when': '${isToday ? i.t('Today') : i.day(next, shop.timezone)} ${i.time(next, shop.timezone)}'});
    }

    return Semantics(
      link: true,
      child: AppCard(
        padding: const EdgeInsets.all(12),
        onTap: () => context.push('/shop/${shop.slug}'),
        child: Row(children: [
          Tile(shop.name, index: index, imageUrl: shop.logoUrl),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(shop.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15, color: AppColors.ink)),
              const SizedBox(height: 3),
              Text.rich(TextSpan(style: const TextStyle(fontSize: 13, color: AppColors.muted), children: [
                if (shop.rating != null) TextSpan(text: '★ ${shop.rating!.toStringAsFixed(1)} ', style: const TextStyle(color: AppColors.ink, fontWeight: FontWeight.w600)) else TextSpan(text: '${i.t('New')} '),
                if (shop.rating != null) TextSpan(text: '(${shop.reviewCount}) '),
                TextSpan(text: '· $where'),
              ])),
              const SizedBox(height: 3),
              Text(nextText(), style: const TextStyle(fontSize: 13, color: AppColors.ok, fontWeight: FontWeight.w500)),
            ]),
          ),
          if (shop.minPriceCents != null)
            Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
              Text(i.t('from'), style: const TextStyle(fontSize: 12, color: AppColors.muted)),
              Text(i.price(shop.minPriceCents!, shop.currency), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600, color: AppColors.ink)),
            ]),
        ]),
      ),
    );
  }
}

/// A shop as a card in a grid: cover on top, details below.
class ShopGridCard extends StatelessWidget {
  const ShopGridCard({super.key, required this.shop, required this.index});
  final ShopCard shop;
  final int index;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final next = shop.nextFreeAt;
    final where = shop.distanceKm != null ? '${shop.distanceKm!.toStringAsFixed(shop.distanceKm! < 10 ? 1 : 0)} ${i.isAr ? 'كم' : 'km'}' : shop.city;
    String nextText() {
      if (next == null) return i.t('No free times this week');
      final at = i.at(next, shop.timezone), today = i.today(shop.timezone);
      final isToday = at.year == today.year && at.month == today.month && at.day == today.day;
      return '${isToday ? i.t('Today') : i.day(next, shop.timezone)} ${i.time(next, shop.timezone)}';
    }

    const bgs = [AppColors.ink, AppColors.brand, AppColors.mint];
    final bg = bgs[index % 3];
    final fg = index % 3 == 0 ? AppColors.onInk : AppColors.ink;
    return Semantics(
      link: true,
      label: shop.name,
      child: Material(
        color: AppColors.surface,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: AppColors.line)),
        child: InkWell(
          onTap: () => context.push('/shop/${shop.slug}'),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            AspectRatio(
              aspectRatio: 4 / 3,
              child: ColoredBox(
                color: bg,
                child: Stack(fit: StackFit.expand, children: [
                  NetImage(shop.coverUrl ?? shop.logoUrl, fallback: Center(child: Text(initials(shop.name), style: TextStyle(color: fg, fontWeight: FontWeight.w800, fontSize: 34, letterSpacing: 1)))),
                  if (shop.coverUrl != null && shop.logoUrl != null)
                    PositionedDirectional(
                      bottom: 8,
                      start: 8,
                      child: Container(
                        width: 36,
                        height: 36,
                        clipBehavior: Clip.antiAlias,
                        decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: AppColors.surface, width: 2)),
                        child: NetImage(shop.logoUrl, fallback: const ColoredBox(color: AppColors.surface)),
                      ),
                    ),
                  if (shop.rating != null)
                    PositionedDirectional(
                      top: 8,
                      start: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                        decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(99)),
                        child: Text('★ ${shop.rating!.toStringAsFixed(1)}', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.ink)),
                      ),
                    ),
                ]),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 9, 10, 11),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(shop.name, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, height: 1.25, color: AppColors.ink)),
                const SizedBox(height: 3),
                Text(shop.rating == null ? '${i.t('New')} · $where' : where, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                const SizedBox(height: 6),
                Text(nextText(), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12, color: AppColors.ok, fontWeight: FontWeight.w600)),
                if (shop.minPriceCents != null) ...[
                  const SizedBox(height: 2),
                  Text('${i.t('from')} ${i.price(shop.minPriceCents!, shop.currency)}', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.ink)),
                ],
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Shops in a grid: two columns on phones, more on wider screens. Rows size to their tallest card.
class ShopGrid extends StatelessWidget {
  const ShopGrid({super.key, required this.shops});
  final List<ShopCard> shops;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, c) {
      const gap = 12.0;
      final cols = (c.maxWidth / 190).floor().clamp(2, 5);
      final rows = <Widget>[];
      for (var r = 0; r < shops.length; r += cols) {
        rows.add(Padding(
          padding: EdgeInsets.only(bottom: r + cols < shops.length ? gap : 0),
          child: IntrinsicHeight(
            child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              for (var k = r; k < r + cols; k++) ...[
                if (k > r) const SizedBox(width: gap),
                Expanded(child: k < shops.length ? ShopGridCard(shop: shops[k], index: k) : const SizedBox()),
              ],
            ]),
          ),
        ));
      }
      return Column(children: rows);
    });
  }
}
