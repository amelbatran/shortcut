import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../app_state.dart';
import '../theme.dart';
import '../widgets.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginState();
}

class _LoginState extends State<LoginScreen> {
  final _phone = TextEditingController(), _name = TextEditingController(), _code = TextEditingController();
  bool _codeStep = false, _busy = false;
  String? _devCode, _error;

  Future<void> _run(Future<void> Function() f) async {
    setState(() { _busy = true; _error = null; });
    try {
      await f();
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = context.app;
    final i = app.i18n;
    return Scaffold(
      appBar: AppBar(title: Text(i.t('Sign in'))),
      body: _codeStep
          ? AppPage(children: [
              H2(i.t('Enter your code')),
              Text.rich(TextSpan(style: const TextStyle(color: AppColors.muted), children: [TextSpan(text: '${i.t('Sent to')} '), TextSpan(text: '\u2066${_phone.text}\u2069.')])),
              if (_devCode != null)
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: AppColors.warnSoft, borderRadius: BorderRadius.circular(12)),
                  child: Text.rich(TextSpan(style: const TextStyle(color: AppColors.warn), children: [
                    TextSpan(text: '${i.t('Development mode: no SMS is sent. Your code is')} '),
                    TextSpan(text: '\u2066${_devCode!}\u2069', style: const TextStyle(fontWeight: FontWeight.w700)),
                  ])),
                ),
              Field(
                label: i.t('6-digit code'),
                controller: _code,
                ltr: true,
                autofocus: true,
                keyboard: TextInputType.number,
                autofill: const [AutofillHints.oneTimeCode],
                style: const TextStyle(fontSize: 22, letterSpacing: 6, color: AppColors.ink),
                onChanged: (v) {
                  final digits = v.replaceAll(RegExp(r'\D'), '');
                  final clipped = digits.length > 6 ? digits.substring(0, 6) : digits;
                  if (clipped != v) _code.value = TextEditingValue(text: clipped, selection: TextSelection.collapsed(offset: clipped.length));
                  setState(() {});
                },
              ),
              if (_error != null) ErrorBox(_error!),
              AppButton(i.t('Sign in'), busy: _busy, onPressed: _code.text.length != 6 ? null : () => _run(() async {
                await app.verify(_phone.text, _code.text, name: _name.text.trim());
                if (!context.mounted) return;
                context.canPop() ? context.pop() : context.go('/');
              })),
              AppButton(i.t('Change number'), variant: ButtonVariant.outline, onPressed: () => setState(() => _codeStep = false)),
            ])
          : AppPage(children: [
              H2(i.t('Sign in with your phone')),
              Muted(i.t('We text you a 6-digit code. No password needed.')),
              Field(label: i.t('Mobile number'), controller: _phone, ltr: true, hint: '010 1234 5678', keyboard: TextInputType.phone, autofill: const [AutofillHints.telephoneNumber], onChanged: (_) => setState(() {})),
              Field(label: i.t('Your name'), controller: _name, hint: i.t('So the barber knows who to expect'), autofill: const [AutofillHints.name]),
              if (_error != null) ErrorBox(_error!),
              AppButton(i.t('Text me a code'), busy: _busy, onPressed: _phone.text.trim().length < 7 ? null : () => _run(() async {
                final r = await app.requestCode(_phone.text);
                setState(() {
                  _phone.text = r.phone;
                  _devCode = r.devCode;
                  _codeStep = true;
                });
              })),
            ]),
    );
  }
}

