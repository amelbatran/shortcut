import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../i18n.dart';
import '../theme.dart';
import '../widgets.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileState();
}

class _ProfileState extends State<ProfileScreen> {
  final _name = TextEditingController();
  bool _sms = true;
  String? _msg, _error, _userId;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final u = context.app.user;
    if (u != null && u.id != _userId) {
      _userId = u.id;
      _name.text = u.name;
      _sms = u.smsOptIn;
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final i = app.i18n;
    final language = AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        H2(i.t('Language')),
        const SizedBox(height: 10),
        Wrap(spacing: 8, children: [for (final l in AppLocale.values) AppChip(l.label, on: l == i.locale, onTap: () => app.setLocale(l))]),
      ]),
    );
    final user = app.user;
    if (user == null) {
      return AppPage(children: [
        H2(i.t('Your profile')),
        Muted(i.t('Sign in with your phone number to book and manage appointments.')),
        AppButton(i.t('Sign in'), onPressed: () => context.push('/login')),
        language,
      ]);
    }

    Future<void> save() async {
      setState(() { _error = null; _msg = null; });
      try {
        await app.api.call('/api/v1/me', method: 'PATCH', body: {'name': _name.text, 'smsOptIn': _sms});
        await app.refresh();
        setState(() => _msg = i.t('Saved.'));
      } catch (e) {
        setState(() => _error = '$e');
      }
    }

    return AppPage(children: [
      Row(children: [
        Expanded(child: H2(i.t('Your profile'))),
        // Sign out where it's easy to find, not only at the bottom.
        AppButton(i.t('Sign out'), small: true, variant: ButtonVariant.outline, onPressed: app.signOut),
      ]),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Field(label: i.t('Name'), controller: _name, autofill: const [AutofillHints.name]),
          const SizedBox(height: 14),
          Text.rich(TextSpan(style: const TextStyle(color: AppColors.muted, fontSize: 13), children: [
            TextSpan(text: '${i.t('Phone')}: '),
            TextSpan(text: '\u2066${user.phone}\u2069'),
          ])),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: Text(i.t('Reminder texts before bookings'), style: const TextStyle(color: AppColors.ink))),
            Switch(value: _sms, onChanged: (v) => setState(() => _sms = v)),
          ]),
          if (_error != null) ...[const SizedBox(height: 8), ErrorBox(_error!)],
          if (_msg != null) ...[const SizedBox(height: 8), Muted(_msg!, small: true)],
          const SizedBox(height: 12),
          AppButton(i.t('Save'), onPressed: save),
        ]),
      ),
      language,
      if (app.memberships.isNotEmpty)
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            H2(i.t('Salon mode')),
            for (final m in app.memberships)
              InkWell(
                onTap: () => context.push('/shop-mode/${m.shopId}'),
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minHeight: 44),
                  child: Row(children: [
                    Expanded(child: Text(m.shopName, style: const TextStyle(fontWeight: FontWeight.w600, color: AppColors.ink))),
                    Muted(i.t(m.role), small: true),
                    const Icon(Icons.chevron_right, color: AppColors.muted),
                  ]),
                ),
              ),
            Muted(i.t('Services, staff and settings are on the web dashboard.'), small: true),
          ]),
        ),
      AppButton(i.t('Sign out'), variant: ButtonVariant.outline, onPressed: app.signOut),
      AppButton(i.t('Delete my account'), variant: ButtonVariant.danger, onPressed: () async {
        if (!await confirmDialog(context, title: i.t('Delete account?'), body: i.t('This cancels your upcoming bookings and removes your details.'), yes: i.t('Delete'), no: i.t('Keep account'), destructive: true)) return;
        try {
          await app.deleteAccount();
        } catch (e) {
          if (context.mounted) await showError(context, i.t('Could not delete'), e);
        }
      }),
    ]);
  }
}
