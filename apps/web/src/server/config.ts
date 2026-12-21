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
    return process.env.DEFAULT_COUNTRY_CODE ?? '1';
  },
  get adminPhones() {
    return (process.env.PLATFORM_ADMIN_PHONES ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  },
  get smsConfigured() {
    return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM_NUMBER);
  },
  /** Show OTP codes on screen: only when no SMS provider is set up and never in production. */
  get exposeDevCodes() {
    return !this.smsConfigured && process.env.NODE_ENV !== 'production';
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? '';
  },
};
