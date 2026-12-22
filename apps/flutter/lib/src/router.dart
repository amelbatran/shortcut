import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'app_state.dart';
import 'theme.dart';
import 'screens/map.dart';
import 'screens/book.dart';
import 'screens/booking.dart';
import 'screens/explore.dart';
import 'screens/lists.dart';
import 'screens/login.dart';
import 'screens/profile.dart';
import 'screens/shop.dart';
import 'screens/shop_mode.dart';

const _tabs = ['/', '/bookings', '/saved', '/profile'];

GoRouter buildRouter() => GoRouter(
      routes: [
        ShellRoute(
          builder: (context, state, child) => _TabShell(location: state.uri.path, child: child),
          routes: [
            // Tabs switch instantly, on a solid background, so two tabs never show at once.
            GoRoute(path: '/', pageBuilder: (_, s) => _tab(s, const ExploreScreen())),
            GoRoute(path: '/bookings', pageBuilder: (_, s) => _tab(s, const BookingsScreen())),
            GoRoute(path: '/saved', pageBuilder: (_, s) => _tab(s, const SavedScreen())),
            GoRoute(path: '/profile', pageBuilder: (_, s) => _tab(s, const ProfileScreen())),
          ],
        ),
        GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
        GoRoute(
          path: '/map',
          builder: (_, s) => MapScreen(query: s.uri.queryParameters['q'] ?? '', day: s.uri.queryParameters['day'] ?? '', focus: s.uri.queryParameters['focus']),
        ),
        GoRoute(path: '/shop/:slug', builder: (_, s) => ShopScreen(slug: s.pathParameters['slug']!)),
        GoRoute(
          path: '/book/:slug',
          builder: (_, s) => BookScreen(
            slug: s.pathParameters['slug']!,
            serviceId: s.uri.queryParameters['serviceId'],
            barberId: s.uri.queryParameters['barberId'],
            rescheduleId: s.uri.queryParameters['rescheduleId'],
          ),
        ),
        GoRoute(path: '/booking/:id', builder: (_, s) => BookingScreen(id: s.pathParameters['id']!, payment: s.uri.queryParameters['payment'])),
        GoRoute(path: '/shop-mode/:shopId', builder: (_, s) => ShopModeScreen(shopId: s.pathParameters['shopId']!)),
      ],
    );

Page<void> _tab(GoRouterState s, Widget child) => NoTransitionPage<void>(key: s.pageKey, child: ColoredBox(color: AppColors.ground, child: child));

/// Turns an app link such as `shortcut://booking/ID?payment=paid` (the payment
/// page sends people back with one) into a route.
String? routeForLink(Uri uri) {
  if (uri.scheme != 'shortcut') return null;
  final path = '/${uri.host}${uri.path}';
  return uri.hasQuery ? '$path?${uri.query}' : path;
}

class _TabShell extends StatelessWidget {
  const _TabShell({required this.location, required this.child});
  final String location;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final i = context.i18n;
    final index = _tabs.indexOf(location).clamp(0, 3);
    final titles = ['', i.t('Bookings'), i.t('Saved'), i.t('Profile')];
    return Scaffold(
      appBar: index == 0 ? null : AppBar(title: Text(titles[index])),
      body: child,
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        onDestinationSelected: (k) => context.go(_tabs[k]),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.explore_outlined), selectedIcon: const Icon(Icons.explore), label: i.t('Explore')),
          NavigationDestination(icon: const Icon(Icons.calendar_today_outlined), selectedIcon: const Icon(Icons.calendar_today), label: i.t('Bookings')),
          NavigationDestination(icon: const Icon(Icons.favorite_border), selectedIcon: const Icon(Icons.favorite), label: i.t('Saved')),
          NavigationDestination(icon: const Icon(Icons.person_outline), selectedIcon: const Icon(Icons.person), label: i.t('Profile')),
        ],
      ),
    );
  }
}
