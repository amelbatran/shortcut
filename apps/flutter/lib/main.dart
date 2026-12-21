import 'dart:async';
import 'dart:ui' show PlatformDispatcher;

import 'package:app_links/app_links.dart';
import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:timezone/data/latest.dart' as tzdata;

import 'src/app_state.dart';
import 'src/i18n.dart';
import 'src/router.dart';
import 'src/theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  tzdata.initializeTimeZones();
  final state = AppState(await Dictionaries.load());
  await state.init(deviceLanguage: PlatformDispatcher.instance.locale.languageCode);
  runApp(ShortcutApp(state: state));
}

class ShortcutApp extends StatefulWidget {
  const ShortcutApp({super.key, required this.state, this.router});
  final AppState state;
  final GoRouter? router;
  @override
  State<ShortcutApp> createState() => _ShortcutAppState();
}

class _ShortcutAppState extends State<ShortcutApp> {
  late final GoRouter _router = widget.router ?? buildRouter();
  StreamSubscription<Uri>? _links;

  @override
  void initState() {
    super.initState();
    if (!kIsWeb) {
      _links = AppLinks().uriLinkStream.listen((uri) {
        final route = routeForLink(uri);
        if (route != null) _router.push(route);
      }, onError: (_) {});
    }
  }

  @override
  void dispose() {
    _links?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AppScope(
        state: widget.state,
        child: ListenableBuilder(
          listenable: widget.state,
          builder: (context, _) {
            final i18n = widget.state.i18n;
            return MaterialApp.router(
              title: 'Shortcut',
              debugShowCheckedModeBanner: false,
              theme: appTheme(),
              routerConfig: _router,
              // Right-to-left is set here rather than through the locale, so the
              // language switches at once, without a restart.
              builder: (context, child) => Directionality(
                textDirection: i18n.dir,
                child: KeyedSubtree(key: ValueKey(i18n.locale), child: child!),
              ),
            );
          },
        ),
      );
}

