import type { Dict } from './index';
import { siteEn } from './ar/site';
import { dashboardEn } from './ar/dashboard';
import { mobileEn } from './ar/mobile';

/** English is the source language: only plural forms live here. */
const base: Dict = {
  '{n} bookings': { one: '{n} booking', other: '{n} bookings' },
  '{n} reviews': { one: '{n} review', other: '{n} reviews' },
  '{n} barbers': { one: '{n} barber', other: '{n} barbers' },
  '{n} services': { one: '{n} service', other: '{n} services' },
  '{n} visits': { one: '{n} visit', other: '{n} visits' },
  '{n} waiting for approval': { one: '{n} waiting for approval', other: '{n} waiting for approval' },
  '{n} months': { one: '{n} month', other: '{n} months' },
  '{n} days': { one: '{n} day', other: '{n} days' },
  '{n} hours': { one: '{n} hour', other: '{n} hours' },
  '{n} min': { other: '{n} min' },
};

export const en: Dict = { ...siteEn, ...dashboardEn, ...mobileEn, ...base };
