import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'i18n.dart';

const _tokenKey = 'shortcut.session';
const _localeKey = 'shortcut.locale';

/// Who is signed in, in which language, and the API client they use.
class AppState extends ChangeNotifier {
  AppState(this._dicts, {FlutterSecureStorage? secure, Api? api})
      : _secure = secure ?? const FlutterSecureStorage(),
        _i18n = I18n(AppLocale.ar, _dicts) {
    this.api = api ?? Api(locale: () => _i18n.locale.name, offlineMessage: () => _i18n.t('Cannot reach Shortcut. Check your connection.'));
  }

  final Dictionaries _dicts;
  final FlutterSecureStorage _secure;
  late final Api api;
  I18n _i18n;
  I18n get i18n => _i18n;

  User? user;
  List<Membership> memberships = const [];
  bool ready = false;

  /// Restores the saved language and session.
  Future<void> init({String? deviceLanguage}) async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_localeKey);
    _i18n = I18n(saved != null ? AppLocale.parse(saved) : (deviceLanguage == 'en' ? AppLocale.en : AppLocale.ar), _dicts);
    try {
      api.token = await _secure.read(key: _tokenKey);
    } catch (_) {
      api.token = null;
    }
    if (api.token != null) await refresh();
    ready = true;
    notifyListeners();
  }

  Future<void> refresh() async {
    try {
      final me = await api.get('/api/v1/me');
      user = User((me['user'] as Map).cast<String, dynamic>());
      memberships = Membership.list(me['memberships']);
    } on ApiError catch (e) {
      if (e.status == 401) await _clear();
    }
    notifyListeners();
  }

  /// Switches the language; signed-in people get their texts in it too.
  Future<void> setLocale(AppLocale l) async {
    _i18n = I18n(l, _dicts);
    notifyListeners();
    (await SharedPreferences.getInstance()).setString(_localeKey, l.name);
    if (user != null) {
      try {
        await api.call('/api/v1/me', method: 'PATCH', body: {'locale': l.name});
      } catch (_) {}
    }
  }

  Future<({String phone, String? devCode})> requestCode(String phone) async {
    final r = await api.post('/api/v1/auth/request-code', {'phone': phone});
    return (phone: r['phone'] as String, devCode: r['devCode'] as String?);
  }

  Future<void> verify(String phone, String code, {String? name}) async {
    final r = await api.post('/api/v1/auth/verify', {'phone': phone, 'code': code, if (name != null && name.isNotEmpty) 'name': name});
    api.token = r['token'] as String;
    await _secure.write(key: _tokenKey, value: api.token);
    user = User((r['user'] as Map).cast<String, dynamic>());
    memberships = Membership.list(r['memberships']);
    notifyListeners();
  }

  Future<void> signOut() async {
    try {
      await api.post('/api/v1/auth/sign-out');
    } catch (_) {}
    await _clear();
    notifyListeners();
  }

  Future<void> deleteAccount() async {
    await api.call('/api/v1/me', method: 'DELETE');
    await _clear();
    notifyListeners();
  }

  Future<void> _clear() async {
    api.token = null;
    user = null;
    memberships = const [];
    try {
      await _secure.delete(key: _tokenKey);
    } catch (_) {}
  }
}

/// Makes the [AppState] available to every screen and rebuilds them when it changes.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}

extension AppContext on BuildContext {
  AppState get app => AppScope.of(this);
  I18n get i18n => AppScope.of(this).i18n;
  String t(String key, [Map<String, Object>? vars]) => AppScope.of(this).i18n.t(key, vars);
}
