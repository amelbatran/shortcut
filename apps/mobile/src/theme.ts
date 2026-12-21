import { brand } from '@shortcut/core';

/** Brand palette (Shortcut Branding Proposal), mapped to UI roles. */
export const colors = {
  ground: brand.cream,
  surface: '#FFFFFF',
  ink: brand.charcoal,
  ink2: '#2E2D2B',
  onInk: brand.cream,
  muted: '#5E5B54',
  mutedOnInk: '#C2BDB0',
  line: '#E7E2D4',
  lineSoft: '#F1EDE2',
  /** Actions: maroon, with cream text. */
  accent: brand.maroon,
  accentSoft: '#FBE5DD',
  accentText: brand.maroon,
  /** The brand mark and highlights. */
  brand: brand.orange,
  mint: brand.mint,
  ok: '#4F5D0F',
  okSoft: '#EEF2CF',
  warn: '#8A5A00',
  warnSoft: '#FDF1D6',
};

export const radius = { md: 12, lg: 16, xl: 18, pill: 999 };
