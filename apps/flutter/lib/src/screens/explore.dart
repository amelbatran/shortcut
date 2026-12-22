import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'filters.dart';
import 'shop_row.dart';

class ExploreScreen extends StatefulWidget {
  const ExploreScreen({super.key});
  @override
  State<ExploreScreen> createState() => _ExploreState();
}

class _ExploreState extends State<ExploreScreen> {
  final _q = TextEditingController();
  String _query = '';
  String _day = '';
  Position? _me;

  /// Asks where the person is (once), so cards show how far each salon is. Quietly does nothing if they say no.
  Future<void> _findMe() async {
    try {
      if (!await Geolocator.isLocationServiceEnabled()) return;
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm != LocationPermission.always && perm != LocationPermission.whileInUse) return;
      final p =
          await Geolocator.getLastKnownPosition() ??
          await Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(accuracy: LocationAccuracy.low, timeLimit: Duration(seconds: 12)),
          );
      if (!mounted) return;
      _me = p;
      await _load();
    } catch (_) {
      // No location: cards show the area instead of a distance.
    }
  }

  List<ShopCard>? _shops;
  Booking? _next;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_shops == null && _error == null) {
      _load();
      _findMe();
    }
  }

  Future<void> _load() async {
    final app = AppScope.read(context);
    try {
      final shops = ShopCard.list((await app.api.get(shopsPath(query: _query, day: _day, lat: _me?.latitude, lng: _me?.longitude)))['shops']);
      Booking? next;
      if (app.user != null) {
        final upcoming = Booking.list((await app.api.get('/api/v1/bookings'))['upcoming']);
        next = upcoming.isEmpty ? null : upcoming.first;
      }
      if (mounted) {
        setState(() {
          _shops = shops;
          _next = next;
          _error = null;
        });
      }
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

  void _pickDay(String day) {
    setState(() {
      _day = day;
      _shops = null;
    });
    _load();
  }

  Future<void> _openMap() async {
    final r = await context.push<(String, String)>(Uri(path: '/map', queryParameters: {if (_query.isNotEmpty) 'q': _query, if (_day.isNotEmpty) 'day': _day}).toString());
    if (r != null && mounted && (r.$1 != _query || r.$2 != _day)) {
      _q.text = r.$1;
      setState(() {
        _query = r.$1;
        _day = r.$2;
        _shops = null;
      });
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final next = _next;
    return Stack(
      children: [
        SafeArea(
          bottom: false,
          child: AppPage(
            onRefresh: _load,
            children: [
              const Align(alignment: AlignmentDirectional.centerStart, child: Wordmark(height: 22)),
              if (next != null)
                AppCard(
                  dark: true,
                  onTap: () => context.push('/booking/${next.id}'),
                  child: Row(
                    children: [
                      DateTile(dow: i.dow(next.startsAt, next.shopTimezone), dom: i.dom(next.startsAt, next.shopTimezone)),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('${i.t('Your next booking')} · ${i.time(next.startsAt, next.shopTimezone)}', style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 12)),
                            const SizedBox(height: 3),
                            Text(
                              i.t('{service} with {barber}', {'service': next.serviceName, 'barber': next.barberName}),
                              style: const TextStyle(color: AppColors.onInk, fontWeight: FontWeight.w600),
                            ),
                            const SizedBox(height: 3),
                            Text(next.shopName, style: const TextStyle(color: AppColors.mutedOnInk, fontSize: 13)),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              TextField(
                controller: _q,
                textInputAction: TextInputAction.search,
                onSubmitted: _search,
                decoration: InputDecoration(
                  hintText: i.t('Search salons or services'),
                  prefixIcon: const Icon(Icons.search, color: AppColors.muted),
                ),
              ),
              FilterChips(
                query: _query,
                day: _day,
                onDay: _pickDay,
                onQuery: (v) {
                  _q.text = v;
                  _search(v);
                },
              ),
              H2(_query.isNotEmpty ? i.t('Salons for "{query}"', {'query': _query}) : i.t('Salons near you')),
              if (_error != null) ErrorBox(_error!),
              if (_shops == null && _error == null) const Loading(),
              if (_shops != null && _shops!.isEmpty) EmptyBox(_day.isNotEmpty ? i.t('No salons have free times then. Try another day.') : i.t('No salons match that yet.')),
              if (_shops != null) ShopGrid(shops: _shops!),
            ],
          ),
        ),
        // Floating "Map" button over the list.
        Positioned(
          bottom: 16,
          left: 16,
          right: 16,
          child: Align(
            alignment: Alignment.centerRight,
            child: Material(
              color: AppColors.ink,
              shape: const StadiumBorder(),
              elevation: 6,
              shadowColor: const Color(0x55000000),
              child: InkWell(
                customBorder: const StadiumBorder(),
                onTap: _openMap,
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.map_outlined, size: 18, color: AppColors.onInk),
                      const SizedBox(width: 8),
                      Text(
                        i.t('Map'),
                        style: const TextStyle(color: AppColors.onInk, fontWeight: FontWeight.w700, fontSize: 14),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }
}
