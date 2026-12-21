import 'package:material_ui/material_ui.dart';

import 'brand.g.dart';

/// Brand palette (Shortcut Branding Proposal), mapped to UI roles like the web app.
abstract final class AppColors {
  static const ground = Brand.cream;
  static const surface = Color(0xFFFFFFFF);
  static const ink = Brand.charcoal;
  static const ink2 = Color(0xFF2E2D2B);
  static const onInk = Brand.cream;
  static const muted = Color(0xFF5E5B54);
  static const mutedOnInk = Color(0xFFC2BDB0);
  static const line = Color(0xFFE7E2D4);
  static const lineSoft = Color(0xFFF1EDE2);
  /// Actions: maroon, with cream text.
  static const accent = Brand.maroon;
  static const accentSoft = Color(0xFFFBE5DD);
  static const accentText = Brand.maroon;
  /// The brand mark and highlights.
  static const brand = Brand.orange;
  static const mint = Brand.mint;
  static const ok = Color(0xFF4F5D0F);
  static const okSoft = Color(0xFFEEF2CF);
  static const warn = Color(0xFF8A5A00);
  static const warnSoft = Color(0xFFFDF1D6);
}

ThemeData appTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AppColors.accent,
    primary: AppColors.accent,
    onPrimary: AppColors.onInk,
    surface: AppColors.ground,
    onSurface: AppColors.ink,
    error: AppColors.accent,
  );
  final border = OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: const BorderSide(color: AppColors.line));
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AppColors.ground,
    appBarTheme: const AppBarTheme(backgroundColor: AppColors.ground, foregroundColor: AppColors.ink, elevation: 0, scrolledUnderElevation: 0, centerTitle: false),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: AppColors.surface,
      border: border,
      enabledBorder: border,
      focusedBorder: border.copyWith(borderSide: const BorderSide(color: AppColors.ink, width: 2)),
      hintStyle: const TextStyle(color: AppColors.muted),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: AppColors.surface,
      indicatorColor: AppColors.lineSoft,
      labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(fontSize: 12, fontWeight: s.contains(WidgetState.selected) ? FontWeight.w600 : FontWeight.w500, color: s.contains(WidgetState.selected) ? AppColors.ink : AppColors.muted)),
    ),
    switchTheme: SwitchThemeData(
      thumbColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? AppColors.onInk : null),
      trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? AppColors.accent : null),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(color: AppColors.ink),
  );
}
