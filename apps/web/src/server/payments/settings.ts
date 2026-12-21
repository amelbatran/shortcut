import { GATEWAYS, type GatewayId } from '@shortcut/core';
import { requireAdmin } from '../access';
import { config } from '../config';
import { db, type Db } from '../db';
import { AppError, notFound } from '../errors';
import type { User } from '../types';
import { gateways } from './index';
import { decryptSecrets, encryptSecrets, maskSecret } from './secrets';
import type { CredentialField, GatewayConfig, GatewayMode } from './types';

interface GatewayRow {
  id: GatewayId;
  mode: GatewayMode;
  publicConfig: Record<string, string>;
  secretsEnc: string;
  isActive: boolean;
  updatedAt: Date;
}

/** What the admin sees for a gateway. Secrets are only ever shown masked. */
export interface GatewaySettingsView {
  id: GatewayId;
  name: string;
  fields: CredentialField[];
  mode: GatewayMode;
  isActive: boolean;
  /** Non-secret values as saved; secret values masked ("••••1234"), or "" when not set. */
  values: Record<string, string>;
  /** Required settings still missing. */
  missing: string[];
  webhookUrl: string;
  returnUrl: string;
  updatedAt: Date | null;
}

export const webhookUrlFor = (id: GatewayId) => `${config.appUrl}/api/v1/payments/webhook/${id}`;
export const returnUrlFor = (id: GatewayId) => `${config.appUrl}/api/v1/payments/return/${id}`;

async function rows(sql: Db): Promise<Map<GatewayId, GatewayRow>> {
  const list = await sql<GatewayRow[]>`SELECT * FROM payment_gateways`;
  return new Map(list.map((r) => [r.id, r]));
}

function configOf(row: GatewayRow): GatewayConfig {
  let secrets: Record<string, string> = {};
  try {
    secrets = decryptSecrets(row.secretsEnc);
  } catch {
    // Key changed since they were saved: treat as not set, so the admin re-enters them.
  }
  return { mode: row.mode, values: { ...row.publicConfig, ...secrets } };
}

function missingFields(id: GatewayId, cfg: GatewayConfig): string[] {
  return gateways[id].fields.filter((f) => f.required && !cfg.values[f.key]?.trim()).map((f) => f.label);
}

export async function listGatewaySettings(user: User | null, sql: Db = db()): Promise<GatewaySettingsView[]> {
  requireAdmin(user);
  const saved = await rows(sql);
  return GATEWAYS.map((id) => {
    const gw = gateways[id];
    const row = saved.get(id);
    const cfg = row ? configOf(row) : { mode: 'test' as const, values: {} };
    const values = Object.fromEntries(gw.fields.map((f) => [f.key, f.secret ? maskSecret(cfg.values[f.key]) : (cfg.values[f.key] ?? '')]));
    return {
      id,
      name: gw.name,
      fields: gw.fields,
      mode: cfg.mode,
      isActive: row?.isActive ?? false,
      values,
      missing: missingFields(id, cfg),
      webhookUrl: webhookUrlFor(id),
      returnUrl: returnUrlFor(id),
      updatedAt: row?.updatedAt ?? null,
    };
  });
}

/**
 * Saves a gateway's settings. A secret left blank keeps the saved one, so the
 * admin never has to see or retype it.
 */
export async function saveGatewaySettings(
  user: User | null,
  id: string,
  input: { mode: GatewayMode; values: Record<string, string | undefined> },
  pool = db(),
) {
  const admin = requireAdmin(user);
  const gw = gateways[id as GatewayId];
  if (!gw) throw notFound('This payment gateway');
  if (input.mode !== 'test' && input.mode !== 'live') throw new AppError('bad_request', 'Choose test or live mode.');
  return pool.begin(async (sql) => {
    const [row] = await sql<GatewayRow[]>`SELECT * FROM payment_gateways WHERE id = ${gw.id} FOR UPDATE`;
    const old = row ? configOf(row) : { mode: 'test' as const, values: {} as Record<string, string> };
    const pub: Record<string, string> = {};
    const secret: Record<string, string> = {};
    for (const f of gw.fields) {
      const given = (input.values[f.key] ?? '').trim();
      const value = f.secret && (given === '' || given.startsWith('••••')) ? (old.values[f.key] ?? '') : given;
      if (value) (f.secret ? secret : pub)[f.key] = value;
    }
    const cfg: GatewayConfig = { mode: input.mode, values: { ...pub, ...secret } };
    const problems = gw.validate(cfg);
    if (problems.length) throw new AppError('bad_request', problems[0]!);
    if (row?.isActive && missingFields(gw.id, cfg).length) {
      throw new AppError('bad_request', 'This gateway is taking payments. Fill in every required setting, or switch payments off first.');
    }
    await sql`
      INSERT INTO payment_gateways (id, mode, public_config, secrets_enc, updated_by, updated_at)
      VALUES (${gw.id}, ${input.mode}, ${sql.json(pub)}, ${encryptSecrets(secret)}, ${admin.id}, now())
      ON CONFLICT (id) DO UPDATE SET mode = EXCLUDED.mode, public_config = EXCLUDED.public_config,
        secrets_enc = EXCLUDED.secrets_enc, updated_by = EXCLUDED.updated_by, updated_at = now()`;
  });
}

/** Picks the gateway that takes payments, or none (null) to switch online payment off. */
export async function setActiveGateway(user: User | null, id: string | null, pool = db()) {
  requireAdmin(user);
  return pool.begin(async (sql) => {
    if (id !== null) {
      const gw = gateways[id as GatewayId];
      if (!gw) throw notFound('This payment gateway');
      const [row] = await sql<GatewayRow[]>`SELECT * FROM payment_gateways WHERE id = ${gw.id} FOR UPDATE`;
      if (!row || missingFields(gw.id, configOf(row)).length) throw new AppError('bad_request', 'Save every required setting for {name} first.', undefined, { name: gw.name });
    }
    await sql`UPDATE payment_gateways SET is_active = false WHERE is_active`;
    if (id !== null) await sql`UPDATE payment_gateways SET is_active = true, updated_at = now() WHERE id = ${id}`;
  });
}

/** The gateway taking payments now, with its decrypted settings. Server-side only. */
export async function getActiveGateway(sql: Db = db()) {
  const [row] = await sql<GatewayRow[]>`SELECT * FROM payment_gateways WHERE is_active`;
  if (!row) return null;
  const cfg = configOf(row);
  if (missingFields(row.id, cfg).length) return null;
  return { gateway: gateways[row.id], cfg };
}

/** A gateway's saved settings whether or not it is active (refunds of older payments). */
export async function getGatewayConfig(id: GatewayId, sql: Db = db()): Promise<GatewayConfig | null> {
  const [row] = await sql<GatewayRow[]>`SELECT * FROM payment_gateways WHERE id = ${id}`;
  return row ? configOf(row) : null;
}

/** Whether clients can pay online at all right now. */
export async function onlinePaymentsEnabled(sql: Db = db()): Promise<boolean> {
  return (await getActiveGateway(sql)) !== null;
}
