import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'app_state.dart';
import 'brand.g.dart';
import 'theme.dart';

/// The SHORTCUT wordmark from the brand book.
class Wordmark extends StatelessWidget {
  const Wordmark({super.key, this.height = 22, this.color = AppColors.brand});
  final double height;
  final Color color;
  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Shortcut',
        image: true,
        child: SvgPicture.string(Brand.wordmarkSvg, height: height, width: height * Brand.wordmarkAspect, colorFilter: ColorFilter.mode(color, BlendMode.srcIn), excludeFromSemantics: true),
      );
}

class H1 extends StatelessWidget {
  const H1(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Semantics(header: true, child: Text(text, style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700, color: AppColors.ink, height: 1.15)));
}

class H2 extends StatelessWidget {
  const H2(this.text, {super.key, this.color = AppColors.ink});
  final String text;
  final Color color;
  @override
  Widget build(BuildContext context) => Semantics(header: true, child: Text(text, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: color)));
}

class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Text(context.i18n.isAr ? text : text.toUpperCase(), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, letterSpacing: 0.8, color: AppColors.muted));
}

class Muted extends StatelessWidget {
  const Muted(this.text, {super.key, this.small = false, this.color = AppColors.muted, this.center = false});
  final String text;
  final bool small, center;
  final Color color;
  @override
  Widget build(BuildContext context) => Text(text, textAlign: center ? TextAlign.center : null, style: TextStyle(color: color, fontSize: small ? 13 : 15, height: 1.4));
}

enum ButtonVariant { primary, dark, outline, danger }

class AppButton extends StatelessWidget {
  const AppButton(this.title, {super.key, this.onPressed, this.variant = ButtonVariant.dark, this.busy = false, this.small = false, this.icon});
  final String title;
  final IconData? icon;
  final VoidCallback? onPressed;
  final ButtonVariant variant;
  final bool busy, small;

  @override
  Widget build(BuildContext context) {
    final (bg, fg, border) = switch (variant) {
      ButtonVariant.primary => (AppColors.accent, AppColors.onInk, AppColors.accent),
      ButtonVariant.dark => (AppColors.ink, AppColors.onInk, AppColors.ink),
      ButtonVariant.outline => (AppColors.surface, AppColors.ink, AppColors.ink),
      ButtonVariant.danger => (AppColors.surface, AppColors.accent, AppColors.line),
    };
    final disabled = onPressed == null || busy;
    return Opacity(
      opacity: onPressed == null ? 0.5 : 1,
      child: SizedBox(
        height: small ? 38 : 52,
        child: TextButton(
          onPressed: disabled ? null : onPressed,
          style: TextButton.styleFrom(
            backgroundColor: bg,
            foregroundColor: fg,
            disabledForegroundColor: fg,
            disabledBackgroundColor: bg,
            padding: EdgeInsets.symmetric(horizontal: small ? 14 : 18),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(small ? 999 : 14), side: BorderSide(color: border)),
            textStyle: TextStyle(fontWeight: FontWeight.w600, fontSize: small ? 13 : 16),
          ),
          child: busy
              ? SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2, color: fg))
              : icon == null
                  ? Text(title, textAlign: TextAlign.center)
                  : Row(mainAxisSize: MainAxisSize.min, children: [Icon(icon, size: small ? 16 : 20, color: fg), const SizedBox(width: 6), Text(title)]),
        ),
      ),
    );
  }
}

class AppChip extends StatelessWidget {
  const AppChip(this.label, {super.key, this.on = false, this.onTap});
  final String label;
  final bool on;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Semantics(
        button: true,
        selected: on,
        child: Material(
          color: on ? AppColors.ink : AppColors.surface,
          shape: StadiumBorder(side: BorderSide(color: on ? AppColors.ink : AppColors.line)),
          child: InkWell(
            customBorder: const StadiumBorder(),
            onTap: onTap,
            child: Container(
              constraints: const BoxConstraints(minHeight: 40),
              padding: const EdgeInsets.symmetric(horizontal: 16),
              alignment: Alignment.center,
              child: Text(label, style: TextStyle(color: on ? AppColors.onInk : AppColors.ink, fontWeight: FontWeight.w500, fontSize: 14)),
            ),
          ),
        ),
      );
}

/// A horizontally scrolling row of chips.
class ChipRow extends StatelessWidget {
  const ChipRow({super.key, required this.children, this.gap = 8});
  final List<Widget> children;
  final double gap;
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: Row(children: [for (var i = 0; i < children.length; i++) ...[if (i > 0) SizedBox(width: gap), children[i]]]),
      );
}

class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.dark = false, this.padding = const EdgeInsets.all(14), this.onTap, this.color});
  final Widget child;
  final bool dark;
  final EdgeInsets padding;
  final VoidCallback? onTap;
  final Color? color;
  @override
  Widget build(BuildContext context) {
    final bg = color ?? (dark ? AppColors.ink : AppColors.surface);
    return Material(
      color: bg,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: dark || color != null ? bg : AppColors.line)),
      clipBehavior: Clip.antiAlias,
      child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
    );
  }
}

String initials(String name) {
  final parts = name.trim().split(RegExp(r'\s+')).where((p) => RegExp('[A-Za-z0-9]').hasMatch(p)).take(2);
  final s = parts.map((p) => p[0].toUpperCase()).join();
  return s.isEmpty ? '?' : s;
}

/// Shop initials on a brand colour: charcoal, orange or mint.
class Tile extends StatelessWidget {
  const Tile(this.name, {super.key, this.index = 0, this.size = 56, this.imageUrl});
  final String name;
  final int index;
  final double size;
  final String? imageUrl;
  @override
  Widget build(BuildContext context) {
    final letters = _letters();
    if (imageUrl != null) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(size / 4.5),
        child: SizedBox.square(dimension: size, child: NetImage(imageUrl, fallback: letters)),
      );
    }
    return letters;
  }

  Widget _letters() {
    const bgs = [AppColors.ink, AppColors.brand, AppColors.mint];
    return Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(color: bgs[index % 3], borderRadius: BorderRadius.circular(size / 4.5)),
      child: Text(initials(name), style: TextStyle(color: index % 3 == 0 ? AppColors.onInk : AppColors.ink, fontWeight: FontWeight.w700, fontSize: size / 3)),
    );
  }
}

class DateTile extends StatelessWidget {
  const DateTile({super.key, required this.dow, required this.dom, this.dim = false});
  final String dow, dom;
  final bool dim;
  @override
  Widget build(BuildContext context) {
    final fg = dim ? AppColors.ink : AppColors.onInk;
    return Container(
      width: 56,
      height: 60,
      decoration: BoxDecoration(color: dim ? AppColors.line : AppColors.accent, borderRadius: BorderRadius.circular(12)),
      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        Text(dow, maxLines: 1, overflow: TextOverflow.fade, softWrap: false, style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, letterSpacing: 0.6, color: fg)),
        Text(dom, style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: fg, height: 1.1)),
      ]),
    );
  }
}

class StatusBadge extends StatelessWidget {
  const StatusBadge(this.status, {super.key});
  final String status;
  static const _map = {
    'confirmed': (AppColors.okSoft, AppColors.ok, 'Confirmed'),
    'completed': (AppColors.okSoft, AppColors.ok, 'Completed'),
    'pending': (AppColors.warnSoft, AppColors.warn, 'Waiting for shop'),
    'cancelled': (AppColors.accentSoft, AppColors.accentText, 'Cancelled'),
    'declined': (AppColors.accentSoft, AppColors.accentText, 'Declined'),
    'no_show': (AppColors.accentSoft, AppColors.accentText, 'Missed'),
  };
  @override
  Widget build(BuildContext context) {
    final (bg, fg, label) = _map[status] ?? (AppColors.lineSoft, AppColors.ink, status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(999)),
      child: Text(context.t(label), style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

class EmptyBox extends StatelessWidget {
  const EmptyBox(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(28),
        decoration: BoxDecoration(color: AppColors.surface, borderRadius: BorderRadius.circular(16), border: Border.all(color: AppColors.line)),
        child: Text(text, textAlign: TextAlign.center, style: const TextStyle(color: AppColors.muted)),
      );
}

class ErrorBox extends StatelessWidget {
  const ErrorBox(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Semantics(
        liveRegion: true,
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: AppColors.accentSoft, borderRadius: BorderRadius.circular(12)),
          child: Text(text, style: const TextStyle(color: AppColors.accentText)),
        ),
      );
}

class Loading extends StatelessWidget {
  const Loading({super.key});
  @override
  Widget build(BuildContext context) => const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator()));
}

/// A labelled text field. `ltr` keeps phone numbers and codes left-to-right in Arabic too.
class Field extends StatelessWidget {
  const Field({super.key, required this.label, required this.controller, this.ltr = false, this.hint, this.keyboard, this.autofill, this.maxLines = 1, this.onChanged, this.style, this.autofocus = false});
  final String label;
  final TextEditingController controller;
  final bool ltr, autofocus;
  final String? hint;
  final TextInputType? keyboard;
  final Iterable<String>? autofill;
  final int maxLines;
  final ValueChanged<String>? onChanged;
  final TextStyle? style;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text(label, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.ink)),
        const SizedBox(height: 6),
        TextField(
          controller: controller,
          textDirection: ltr ? TextDirection.ltr : null,
          textAlign: ltr && context.i18n.isAr ? TextAlign.right : TextAlign.start,
          keyboardType: keyboard,
          autofillHints: autofill,
          maxLines: maxLines,
          minLines: maxLines > 1 ? 3 : 1,
          autofocus: autofocus,
          onChanged: onChanged,
          style: style ?? const TextStyle(fontSize: 16, color: AppColors.ink),
          decoration: InputDecoration(hintText: hint),
        ),
      ]);
}

/// A scrolling page with optional pinned footer (the booking button, for example).
class AppPage extends StatelessWidget {
  const AppPage({super.key, required this.children, this.footer, this.onRefresh, this.gap = 16, this.hero});
  final List<Widget> children;
  final List<Widget>? footer;
  final Future<void> Function()? onRefresh;
  final double gap;

  /// Shown first, edge to edge and up to the top of the screen.
  final Widget? hero;
  @override
  Widget build(BuildContext context) {
    final spaced = [for (var i = 0; i < children.length; i++) ...[if (i > 0) SizedBox(height: gap), children[i]]];
    Widget list = hero == null
        ? ListView(padding: const EdgeInsets.fromLTRB(20, 16, 20, 40), children: spaced)
        : ListView(padding: const EdgeInsets.only(bottom: 40), children: [
            hero!,
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: spaced),
            ),
          ]);
    if (onRefresh != null) list = RefreshIndicator(onRefresh: onRefresh!, color: AppColors.accent, child: list);
    return Column(children: [
      Expanded(child: list),
      if (footer != null)
        Container(
          decoration: const BoxDecoration(color: AppColors.surface, border: Border(top: BorderSide(color: AppColors.line))),
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
          child: SafeArea(top: false, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (var i = 0; i < footer!.length; i++) ...[if (i > 0) const SizedBox(height: 10), footer![i]]])),
        ),
    ]);
  }
}

/// Loads data from the API and shows a spinner, an error, or the content.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder});
  final Future<T> Function(Api api) load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;
  @override
  State<Loader<T>> createState() => LoaderState<T>();
}

class LoaderState<T> extends State<Loader<T>> {
  T? _data;
  String? _error;

  @override
  void initState() {
    super.initState();
    reload();
  }

  Future<void> reload() async {
    try {
      final d = await widget.load(AppScope.read(context).api);
      if (mounted) setState(() { _data = d; _error = null; });
    } catch (e) {
      if (mounted) setState(() => _error = e is ApiError ? e.message : AppScope.read(context).i18n.t('Something went wrong. Try again.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_data != null) return widget.builder(context, _data as T, reload);
    // A solid background, so a page sliding in while it loads never shows the one under it.
    if (_error != null) {
      return ColoredBox(
        color: AppColors.ground,
        child: SafeArea(
          child: AppPage(children: [ErrorBox(_error!), AppButton(context.t('Try again'), variant: ButtonVariant.outline, onPressed: () {
            setState(() => _error = null);
            reload();
          })]),
        ),
      );
    }
    return const ColoredBox(color: AppColors.ground, child: SizedBox.expand(child: Loading()));
  }
}

/// Shows an API error from an action as a dialog.
Future<void> showError(BuildContext context, String title, Object e) => showDialog<void>(
      context: context,
      builder: (c) => AlertDialog(title: Text(title), content: Text(e is ApiError ? e.message : '$e'), actions: [TextButton(onPressed: () => Navigator.pop(c), child: Text(context.t('OK')))]),
    );

Future<bool> confirmDialog(BuildContext context, {required String title, String? body, required String yes, required String no, bool destructive = false}) async =>
    await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text(title),
        content: body != null ? Text(body) : null,
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(no)),
          TextButton(onPressed: () => Navigator.pop(c, true), style: TextButton.styleFrom(foregroundColor: destructive ? AppColors.accent : AppColors.ink), child: Text(yes)),
        ],
      ),
    ) ??
    false;

/// A picture from the server that fills its box, with [fallback] while loading or if it fails.
class NetImage extends StatelessWidget {
  const NetImage(this.url, {super.key, required this.fallback});
  final String? url;
  final Widget fallback;
  @override
  Widget build(BuildContext context) {
    if (url == null) return fallback;
    return Image.network(
      url!,
      fit: BoxFit.cover,
      gaplessPlayback: true,
      frameBuilder: (context, child, frame, sync) => sync || frame != null ? child : fallback,
      errorBuilder: (_, _, _) => fallback,
    );
  }
}
