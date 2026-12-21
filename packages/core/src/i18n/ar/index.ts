import type { Dict } from '../index';
import { common } from './common';
import { site } from './site';
import { dashboard } from './dashboard';
import { mobile } from './mobile';

/** Arabic (Egypt). Keys are the English source strings. */
export const ar: Dict = { ...mobile, ...dashboard, ...site, ...common };
