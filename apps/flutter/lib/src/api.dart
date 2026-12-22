import 'dart:convert';

import 'package:http/http.dart' as http;

/// The Shortcut server. Pass --dart-define=API_URL=http://10.0.2.2:3000 to use a local one.
const apiBase = String.fromEnvironment('API_URL', defaultValue: 'https://shortcut-zmcw8.ondigitalocean.app');

/// Picture URLs come back as paths on the server; make them whole.
String? absUrl(Object? u) => u is! String || u.isEmpty ? null : (u.startsWith('http') ? u : '$apiBase$u');

class ApiError implements Exception {
  ApiError(this.message, this.status, [this.code]);
  final String message;
  final int status;
  final String? code;
  @override
  String toString() => message;
}

/// JSON client for /api/v1. Errors come back in the app's language.
class Api {
  Api({required this.locale, required this.offlineMessage, http.Client? client}) : _http = client ?? http.Client();

  final String Function() locale;
  final String Function() offlineMessage;
  final http.Client _http;
  String? token;

  Future<Map<String, dynamic>> call(String path, {String method = 'GET', Object? body}) async {
    final req = http.Request(method, Uri.parse('$apiBase$path'))
      ..headers.addAll({
        'Accept': 'application/json',
        'X-Client': 'mobile',
        'Accept-Language': locale(),
        if (body != null) 'Content-Type': 'application/json',
        if (token != null) 'Authorization': 'Bearer $token',
      });
    if (body != null) req.body = jsonEncode(body);
    http.Response res;
    try {
      res = await http.Response.fromStream(await _http.send(req));
    } catch (_) {
      throw ApiError(offlineMessage(), 0);
    }
    Map<String, dynamic> json;
    try {
      json = (jsonDecode(utf8.decode(res.bodyBytes)) as Map).cast<String, dynamic>();
    } catch (_) {
      json = {};
    }
    if (res.statusCode >= 400) {
      final err = json['error'] is Map ? json['error'] as Map : const {};
      throw ApiError(err['message'] as String? ?? 'Request failed (${res.statusCode})', res.statusCode, err['code'] as String?);
    }
    return json;
  }

  Future<Map<String, dynamic>> get(String path) => call(path);
  Future<Map<String, dynamic>> post(String path, [Object? body = const {}]) => call(path, method: 'POST', body: body);
}

int _int(Object? v) => (v as num?)?.toInt() ?? 0;
List<Map<String, dynamic>> _list(Object? v) => ((v as List?) ?? const []).map((e) => (e as Map).cast<String, dynamic>()).toList();

class User {
  User(Map<String, dynamic> j)
      : id = j['id'] as String,
        phone = j['phone'] as String,
        name = j['name'] as String? ?? '',
        smsOptIn = j['smsOptIn'] as bool? ?? true,
        isPlatformAdmin = j['isPlatformAdmin'] as bool? ?? false;
  final String id, phone, name;
  final bool smsOptIn, isPlatformAdmin;
}

class Membership {
  Membership(Map<String, dynamic> j)
      : shopId = j['shopId'] as String,
        role = j['role'] as String,
        shopName = j['shopName'] as String,
        shopSlug = j['shopSlug'] as String? ?? '';
  final String shopId, role, shopName, shopSlug;
  static List<Membership> list(Object? v) => _list(v).map(Membership.new).toList();
}

class ShopCard {
  ShopCard(Map<String, dynamic> j)
      : id = j['id'] as String,
        name = j['name'] as String,
        slug = j['slug'] as String,
        city = j['city'] as String? ?? '',
        addressLine = j['addressLine'] as String? ?? '',
        timezone = j['timezone'] as String? ?? 'Africa/Cairo',
        rating = (j['rating'] as num?)?.toDouble(),
        reviewCount = _int(j['reviewCount']),
        minPriceCents = (j['minPriceCents'] as num?)?.toInt(),
        currency = j['currency'] as String? ?? 'EGP',
        distanceKm = (j['distanceKm'] as num?)?.toDouble(),
        latitude = (j['latitude'] as num?)?.toDouble(),
        longitude = (j['longitude'] as num?)?.toDouble(),
        nextFreeAt = j['nextFreeAt'] as String?,
        logoUrl = absUrl(j['logoUrl']),
        coverUrl = absUrl(j['coverUrl']);
  final String id, name, slug, city, addressLine, timezone, currency;
  final String? logoUrl, coverUrl;

  /// The salon's area and how far away it is: "Maadi - 2.4 km". Just the area when we don't know where you are.
  String whereLabel(bool arabic) {
    final parts = addressLine.split(',').map((p) => p.trim()).where((p) => p.isNotEmpty).toList();
    final area = parts.length > 1 ? parts.last : city;
    final km = distanceKm;
    if (km == null) return area;
    return '$area - ${km.toStringAsFixed(km < 10 ? 1 : 0)} ${arabic ? 'كم' : 'km'}';
  }
  final double? rating, distanceKm, latitude, longitude;
  final int reviewCount;
  final int? minPriceCents;
  final String? nextFreeAt;
  static List<ShopCard> list(Object? v) => _list(v).map(ShopCard.new).toList();
}

class Service {
  Service(Map<String, dynamic> j)
      : id = j['id'] as String,
        name = j['name'] as String,
        description = j['description'] as String? ?? '',
        durationMin = _int(j['durationMin']),
        priceCents = _int(j['priceCents']),
        imageUrl = absUrl(j['imageUrl']);
  final String id, name, description;
  final int durationMin, priceCents;
  final String? imageUrl;
}

class Barber {
  Barber(Map<String, dynamic> j)
      : id = j['id'] as String,
        displayName = j['displayName'] as String,
        serviceIds = ((j['serviceIds'] as List?) ?? const []).cast<String>();
  final String id, displayName;
  final List<String> serviceIds;
}

class Policy {
  Policy(Map<String, dynamic> j)
      : cancelWindowHours = _int(j['cancelWindowHours']),
        bookingWindowDays = _int(j['bookingWindowDays']),
        autoConfirm = j['autoConfirm'] as bool? ?? true,
        onlinePayment = j['onlinePayment'] as String? ?? 'off',
        depositPercent = _int(j['depositPercent'] ?? 30);
  final int cancelWindowHours, bookingWindowDays, depositPercent;
  final bool autoConfirm;
  final String onlinePayment;
}

/// What the client pays online before the booking is held (mirrors core's requiredOnlineCents).
int requiredOnlineCents(int priceCents, String mode, int depositPercent) {
  if (priceCents <= 0) return 0;
  if (mode == 'full') return priceCents;
  if (mode == 'deposit') {
    final pct = depositPercent.clamp(1, 100);
    final rounded = ((priceCents * pct) / 100 / 100).ceil() * 100;
    return rounded < 100 ? 100.clamp(0, priceCents) : rounded.clamp(0, priceCents);
  }
  return 0;
}

class Storefront {
  Storefront(Map<String, dynamic> j)
      : shopId = (j['shop'] as Map)['id'] as String,
        name = (j['shop'] as Map)['name'] as String,
        slug = (j['shop'] as Map)['slug'] as String,
        description = (j['shop'] as Map)['description'] as String? ?? '',
        addressLine = (j['shop'] as Map)['addressLine'] as String? ?? '',
        city = (j['shop'] as Map)['city'] as String? ?? '',
        latitude = ((j['shop'] as Map)['latitude'] as num?)?.toDouble(),
        longitude = ((j['shop'] as Map)['longitude'] as num?)?.toDouble(),
        logoUrl = absUrl((j['shop'] as Map)['logoUrl']),
        coverUrl = absUrl((j['shop'] as Map)['coverUrl']),
        timezone = (j['shop'] as Map)['timezone'] as String? ?? 'Africa/Cairo',
        currency = (j['shop'] as Map)['currency'] as String? ?? 'EGP',
        policy = Policy(((j['shop'] as Map)['policy'] as Map).cast<String, dynamic>()),
        services = _list(j['services']).map(Service.new).toList(),
        barbers = _list(j['barbers']).map(Barber.new).toList(),
        onlinePayments = j['onlinePayments'] as bool? ?? false,
        rating = (j['rating'] as num?)?.toDouble(),
        reviewCount = _int(j['reviewCount']),
        reviews = _list(j['reviews']),
        hours = _list(j['hours']),
        isFavorite = j['isFavorite'] as bool? ?? false;
  final String shopId, name, slug, description, addressLine, city, timezone, currency;
  final double? latitude, longitude;
  final String? logoUrl, coverUrl;
  final Policy policy;
  final List<Service> services;
  final List<Barber> barbers;
  final bool onlinePayments, isFavorite;
  final double? rating;
  final int reviewCount;
  final List<Map<String, dynamic>> reviews, hours;
}

class Booking {
  Booking(Map<String, dynamic> j)
      : id = j['id'] as String,
        serviceId = j['serviceId'] as String? ?? '',
        barberId = j['barberId'] as String? ?? '',
        clientName = j['clientName'] as String? ?? '',
        startsAt = j['startsAt'] as String,
        endsAt = j['endsAt'] as String,
        status = j['status'] as String,
        source = j['source'] as String? ?? '',
        priceCents = _int(j['priceCents']),
        currency = j['currency'] as String? ?? 'EGP',
        notes = j['notes'] as String? ?? '',
        statusReason = j['statusReason'] as String? ?? '',
        shopName = j['shopName'] as String? ?? '',
        shopSlug = j['shopSlug'] as String? ?? '',
        shopTimezone = j['shopTimezone'] as String? ?? 'Africa/Cairo',
        shopAddress = j['shopAddress'] as String? ?? '',
        barberName = j['barberName'] as String? ?? '',
        serviceName = j['serviceName'] as String? ?? '',
        durationMin = _int(j['durationMin']),
        hasReview = j['hasReview'] as bool? ?? false,
        paymentStatus = j['paymentStatus'] as String? ?? 'none',
        paidCents = _int(j['paidCents']),
        holdExpiresAt = j['holdExpiresAt'] as String?,
        checkoutUrl = j['checkoutUrl'] as String?;
  final String id, serviceId, barberId, clientName, startsAt, endsAt, status, source, currency, notes, statusReason;
  final String shopName, shopSlug, shopTimezone, shopAddress, barberName, serviceName, paymentStatus;
  final int priceCents, durationMin, paidCents;
  final bool hasReview;
  final String? holdExpiresAt, checkoutUrl;
  bool get active => status == 'confirmed' || status == 'pending';
  static List<Booking> list(Object? v) => _list(v).map(Booking.new).toList();
}
