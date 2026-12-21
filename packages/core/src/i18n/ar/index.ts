import type { Dict } from '../index';
import { common } from './common';
import { site } from './site';
import { dashboard } from './dashboard';
import { mobile } from './mobile';
import { payments } from './payments';

/** Arabic (Egypt). Keys are the English source strings. */
export const ar: Dict = { ...payments, ...mobile, ...dashboard, ...site, ...common };
