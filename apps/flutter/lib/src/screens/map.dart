import 'package:flutter/foundation.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart' hide Path;
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'filters.dart';
import 'shop_row.dart';

const cairo = LatLng(30.0444, 31.2357);

/// Street map tiles from OpenStreetMap. No key needed; fine while testing. Before a
/// wide launch, move to a tile provider with a plan (MapTiler, Stadia or Google),
/// since OpenStreetMap's own servers are not meant for heavy app traffic.
TileLayer mapTiles({bool satellite = false}) => satellite
    // Satellite photos from Esri's World Imagery (no key needed at this scale).
    ? TileLayer(
        urlTemplate: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        userAgentPackageName: 'app.shortcut.flutter',
        maxNativeZoom: 18,
      )
    : TileLayer(
        urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
        userAgentPackageName: 'app.shortcut.flutter',
        maxNativeZoom: 19,
      );

/// The map data credit the tiles' licence asks for.
Widget mapCredit({bool satellite = false}) => Align(
      alignment: AlignmentDirectional.bottomStart,
      child: Padding(
        padding: const EdgeInsets.all(4),
        child: DecoratedBox(
          decoration: const BoxDecoration(color: Color(0xCCFFFFFF), borderRadius: BorderRadius.all(Radius.circular(4))),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 1),
            child: Text(satellite ? 'Esri, Maxar, Earthstar Geographics' : '© OpenStreetMap contributors', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 9, color: Color(0xFF444444))),
          ),
        ),
      ),
    );

/// A map pin: a rounded label with a point underneath. Selected pins turn maroon.
class ShopPin extends StatelessWidget {
  const ShopPin({super.key, required this.label, this.selected = false});
  final String label;
  final bool selected;
  static const width = 104.0, height = 46.0;

  @override
  Widget build(BuildContext context) {
    final bg = selected ? AppColors.accent : AppColors.ink;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Container(
        constraints: const BoxConstraints(minHeight: 32),
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: bg,
          borderRadius: BorderRadius.circular(99),
          border: Border.all(color: AppColors.onInk, width: 2),
          boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 6, offset: Offset(0, 2))],
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Container(width: 7, height: 7, decoration: const BoxDecoration(color: AppColors.brand, shape: BoxShape.circle)),
          const SizedBox(width: 5),
          Flexible(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: AppColors.onInk, fontSize: 12, fontWeight: FontWeight.w700))),
        ]),
      ),
      CustomPaint(size: const Size(12, 7), painter: _Tail(bg)),
    ]);
  }
}

class _Tail extends CustomPainter {
  _Tail(this.color);
  final Color color;
  @override
  void paint(Canvas canvas, Size size) {
    final path = Path()
      ..moveTo(0, 0)
      ..lineTo(size.width, 0)
      ..lineTo(size.width / 2, size.height)
      ..close();
    canvas.drawPath(path, Paint()..color = color);
  }

  @override
  bool shouldRepaint(_Tail old) => old.color != color;
}

/// "You are here": a maroon dot with a soft ring.
class MeDot extends StatelessWidget {
  const MeDot({super.key});
  @override
  Widget build(BuildContext context) => Container(
        decoration: BoxDecoration(color: AppColors.accent.withValues(alpha: 0.18), shape: BoxShape.circle),
        alignment: Alignment.center,
        child: Container(
          width: 16,
          height: 16,
          decoration: BoxDecoration(color: AppColors.accent, shape: BoxShape.circle, border: Border.all(color: AppColors.onInk, width: 3)),
        ),
      );
}

bool get _isApple => defaultTargetPlatform == TargetPlatform.iOS || defaultTargetPlatform == TargetPlatform.macOS;

/// Asks how to see a shop's location: on Shortcut's map, or directions in Google Maps or Apple Maps.
Future<void> showLocationChoices(BuildContext context, {required String slug, required String name, required double lat, required double lng}) {
  final i = context.i18n;
  Future<void> open(String url) => launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  return showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    backgroundColor: AppColors.ground,
    builder: (sheet) => SafeArea(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          H2(name),
          const SizedBox(height: 12),
          _Choice(icon: Icons.map_outlined, label: i.t('See it on the map with other salons'), onTap: () {
            Navigator.pop(sheet);
            context.push(Uri(path: '/map', queryParameters: {'focus': slug}).toString());
          }),
          _Choice(icon: Icons.directions, label: i.t('Directions in Google Maps'), onTap: () {
            Navigator.pop(sheet);
            open('https://www.google.com/maps/dir/?api=1&destination=$lat,$lng');
          }),
          if (_isApple || kIsWeb)
            _Choice(icon: Icons.directions_outlined, label: i.t('Directions in Apple Maps'), onTap: () {
              Navigator.pop(sheet);
              open('https://maps.apple.com/?daddr=$lat,$lng&q=${Uri.encodeQueryComponent(name)}');
            }),
        ]),
      ),
    ),
  );
}

class _Choice extends StatelessWidget {
  const _Choice({required this.icon, required this.label, required this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
        child: AppCard(
          onTap: onTap,
          child: Row(children: [
            Icon(icon, color: AppColors.accent),
            const SizedBox(width: 12),
            Expanded(child: Text(label, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink))),
            const Icon(Icons.chevron_right, color: AppColors.muted),
          ]),
        ),
      );
}

/// A small, still map of one place. Tapping it calls [onTap].
class MapThumbnail extends StatelessWidget {
  const MapThumbnail({super.key, required this.lat, required this.lng, required this.label, required this.onTap});
  final double lat, lng;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final at = LatLng(lat, lng);
    return Semantics(
      button: true,
      label: context.i18n.t('Map'),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(16),
        child: SizedBox(
          height: 110,
          child: Stack(children: [
            IgnorePointer(
              child: FlutterMap(
                options: MapOptions(initialCenter: at, initialZoom: 14, interactionOptions: const InteractionOptions(flags: InteractiveFlag.none)),
                children: [
                  mapTiles(),
                  MarkerLayer(markers: [Marker(point: at, width: ShopPin.width, height: ShopPin.height, alignment: Alignment.topCenter, child: ShopPin(label: label, selected: true))]),
                ],
              ),
            ),
            Positioned.fill(child: Material(type: MaterialType.transparency, child: InkWell(onTap: onTap))),
            PositionedDirectional(
              end: 8,
              bottom: 8,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(99), border: Border.all(color: AppColors.line)),
                child: Row(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.open_in_full, size: 14, color: AppColors.ink),
                  const SizedBox(width: 4),
                  Text(context.i18n.t('Map'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.ink)),
                ]),
              ),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Every shop on a map, with the same search and filters as Explore.
class MapScreen extends StatefulWidget {
  const MapScreen({super.key, this.query = '', this.day = '', this.focus});
  final String query, day;
  final String? focus;
  @override
  State<MapScreen> createState() => _MapScreenState();
}

class _MapScreenState extends State<MapScreen> {
  final _map = MapController();
  late final _q = TextEditingController(text: widget.query);
  late String _query = widget.query, _day = widget.day;
  List<ShopCard> _shops = const [];
  bool _satellite = false;
  ShopCard? _selected;
  LatLng? _me;
  bool _loading = true, _locating = false, _fitted = false;
  String? _error;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_loading && _error == null && _shops.isEmpty) _load();
  }

  Future<void> _load() async {
    final app = AppScope.read(context);
    setState(() => _loading = true);
    try {
      final shops = ShopCard.list((await app.api.get(shopsPath(query: _query, day: _day, lat: _me?.latitude, lng: _me?.longitude, limit: 100)))['shops'])
          .where((s) => s.latitude != null && s.longitude != null)
          .toList();
      if (!mounted) return;
      setState(() {
        _shops = shops;
        _error = null;
        _loading = false;
        _selected = shops.where((s) => s.slug == (_selected?.slug ?? widget.focus)).firstOrNull;
      });
      _frame();
    } on ApiError catch (e) {
      if (mounted) {
        setState(() {
          _error = e.message;
          _loading = false;
        });
      }
    }
  }

  /// Moves the map to the focused shop the first time, and to fit the results after a new search.
  void _frame() {
    final sel = _selected;
    if (!_fitted && sel != null) {
      _map.move(LatLng(sel.latitude!, sel.longitude!), 15);
    } else if (_shops.length == 1) {
      _map.move(LatLng(_shops.first.latitude!, _shops.first.longitude!), 14);
    } else if (_shops.length > 1) {
      _map.fitCamera(CameraFit.coordinates(
        coordinates: [for (final s in _shops) LatLng(s.latitude!, s.longitude!), ?_me],
        padding: const EdgeInsets.fromLTRB(48, 200, 48, 220),
        maxZoom: 15,
      ));
    }
    _fitted = true;
  }

  void _setQuery(String q) {
    _query = q.trim();
    _q.text = _query;
    _selected = null;
    _load();
  }

  void _setDay(String d) {
    _day = d;
    _selected = null;
    _load();
  }

  Future<void> _locate() async {
    final i = context.i18n;
    setState(() => _locating = true);
    try {
      var perm = await Geolocator.checkPermission();
      if (perm == LocationPermission.denied) perm = await Geolocator.requestPermission();
      if (perm == LocationPermission.denied || perm == LocationPermission.deniedForever || !await Geolocator.isLocationServiceEnabled()) {
        if (mounted) _say(i.t('Location is off. Turn it on in Settings to see salons near you.'));
        return;
      }
      final p = await Geolocator.getCurrentPosition(locationSettings: const LocationSettings(accuracy: LocationAccuracy.medium, timeLimit: Duration(seconds: 15)));
      if (!mounted) return;
      setState(() => _me = LatLng(p.latitude, p.longitude));
      _map.move(_me!, 14);
      _fitted = true;
      await _load();
    } catch (_) {
      if (mounted) _say(i.t('Location is off. Turn it on in Settings to see salons near you.'));
    } finally {
      if (mounted) setState(() => _locating = false);
    }
  }

  void _say(String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

  void _close() => context.pop((_query, _day));

  String _pinLabel(BuildContext context, ShopCard s) {
    final i = context.i18n;
    return s.minPriceCents != null ? i.price(s.minPriceCents!, s.currency) : s.name;
  }

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final sel = _selected;
    return Scaffold(
      body: Stack(children: [
        FlutterMap(
          mapController: _map,
          options: MapOptions(
            initialCenter: cairo,
            initialZoom: 12,
            minZoom: 5,
            maxZoom: 18,
            interactionOptions: const InteractionOptions(flags: InteractiveFlag.all & ~InteractiveFlag.rotate),
            onTap: (_, _) => setState(() => _selected = null),
          ),
          children: [
            mapTiles(satellite: _satellite),
            if (_me != null) MarkerLayer(markers: [Marker(point: _me!, width: 44, height: 44, child: const MeDot())]),
            MarkerLayer(markers: [
              for (final s in _shops.where((s) => s.id != sel?.id))
                Marker(
                  point: LatLng(s.latitude!, s.longitude!),
                  width: ShopPin.width,
                  height: ShopPin.height,
                  alignment: Alignment.topCenter,
                  child: GestureDetector(
                    onTap: () => setState(() => _selected = s),
                    child: Semantics(button: true, label: s.name, child: ShopPin(label: _pinLabel(context, s))),
                  ),
                ),
              // The selected pin last, so it sits on top.
              if (sel != null)
                Marker(
                  point: LatLng(sel.latitude!, sel.longitude!),
                  width: ShopPin.width,
                  height: ShopPin.height,
                  alignment: Alignment.topCenter,
                  child: Semantics(selected: true, label: sel.name, child: ShopPin(label: _pinLabel(context, sel), selected: true)),
                ),
            ]),
            mapCredit(satellite: _satellite),
          ],
        ),
        // Search and filters, over the map.
        SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                _RoundButton(icon: Icons.arrow_back, label: MaterialLocalizations.of(context).backButtonTooltip, onTap: _close),
                const SizedBox(width: 8),
                Expanded(
                  child: Material(
                    elevation: 2,
                    shadowColor: const Color(0x33000000),
                    borderRadius: BorderRadius.circular(14),
                    child: TextField(
                      controller: _q,
                      textInputAction: TextInputAction.search,
                      onSubmitted: _setQuery,
                      decoration: InputDecoration(hintText: i.t('Search salons or services'), prefixIcon: const Icon(Icons.search, color: AppColors.muted)),
                    ),
                  ),
                ),
              ]),
              const SizedBox(height: 8),
              FilterChips(query: _query, day: _day, onQuery: _setQuery, onDay: _setDay),
              if (_loading) const Padding(padding: EdgeInsets.only(top: 10), child: Center(child: SizedBox.square(dimension: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: AppColors.accent)))),
              if (!_loading && _error != null) Padding(padding: const EdgeInsets.only(top: 8), child: ErrorBox(_error!)),
              if (!_loading && _error == null && _shops.isEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: AppCard(child: Text(_day.isNotEmpty ? i.t('No salons have free times then. Try another day.') : i.t('No salons match that yet.'), style: const TextStyle(color: AppColors.ink))),
                ),
            ]),
          ),
        ),
        // The chosen shop, and the map's own buttons.
        Positioned(
          left: 12,
          right: 12,
          bottom: 0,
          child: SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  const Spacer(),
                  _RoundButton(
                    icon: _satellite ? Icons.map_outlined : Icons.satellite_alt_outlined,
                    label: _satellite ? i.t('Map') : i.t('Satellite'),
                    onTap: () => setState(() => _satellite = !_satellite),
                  ),
                  const SizedBox(width: 8),
                  _RoundButton(icon: _locating ? Icons.more_horiz : Icons.my_location, label: i.t('My location'), onTap: _locating ? null : _locate),
                ]),
                const SizedBox(height: 10),
                if (sel != null)
                  DecoratedBox(
                    decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), boxShadow: const [BoxShadow(color: Color(0x33000000), blurRadius: 14, offset: Offset(0, 4))]),
                    child: ShopRow(shop: sel, index: _shops.indexOf(sel)),
                  ),
              ]),
            ),
          ),
        ),
      ]),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({required this.icon, required this.label, this.onTap});
  final IconData icon;
  final String label;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        label: label,
        excludeSemantics: true,
        child: Material(
          color: AppColors.surface,
          shape: const CircleBorder(side: BorderSide(color: AppColors.line)),
          elevation: 2,
          shadowColor: const Color(0x33000000),
          child: InkWell(customBorder: const CircleBorder(), onTap: onTap, child: SizedBox.square(dimension: 48, child: Icon(icon, color: AppColors.ink))),
        ),
      );
}
