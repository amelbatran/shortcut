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
          Tile(shop.name, index: index),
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
