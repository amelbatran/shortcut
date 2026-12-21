export const config = {
  get appUrl() {
    return process.env.APP_URL ?? 'http://localhost:3000';
  },
  get sessionSecret() {
    const s = process.env.SESSION_SECRET ?? '';
    if (process.env.NODE_ENV === 'production' && s.length < 32) throw new Error('SESSION_SECRET must be at least 32 characters');
    return s || 'dev-only-secret';
  },
  get defaultCountryCode() {
    return process.env.DEFAULT_COUNTRY_CODE ?? '20';
  },
  get adminPhones() {
    return (process.env.PLATFORM_ADMIN_PHONES ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  },
  get smsConfigured() {
    return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
  },
  /**
   * Show sign-in codes on screen when no SMS provider is set up. On by default in
   * development; a production build needs SHOW_DEV_CODES=true (demos and staging only).
   */
  get exposeDevCodes() {
    if (this.smsConfigured) return false;
    return process.env.NODE_ENV !== 'production' || process.env.SHOW_DEV_CODES === 'true';
  },
  /** Monthly fee for a shop after its free months, in the platform currency's minor units. */
  get monthlyFeeCents() {
    return Math.round(Number(process.env.SHOP_MONTHLY_FEE ?? '500') * 100);
  },
  get platformCurrency() {
    return process.env.PLATFORM_CURRENCY ?? 'EGP';
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? '';
  },
};
