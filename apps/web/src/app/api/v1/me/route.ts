import { z } from 'zod';
import { route } from '@/server/api';
import { requireUser, membershipsOf } from '@/server/access';
import { deleteAccount, updateProfile } from '@/server/auth';

export const GET = route(async ({ user }) => {
  const u = requireUser(user);
  return { user: u, memberships: await membershipsOf(u.id) };
});

const profile = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  email: z.string().email().nullable().optional(),
  smsOptIn: z.boolean().optional(),
  locale: z.enum(['ar', 'en']).optional(),
});

export const PATCH = route(async ({ user, body }) => ({ user: await updateProfile(requireUser(user).id, await body(profile)) }));

export const DELETE = route(async ({ user }) => {
  await deleteAccount(requireUser(user).id);
  return { ok: true };
});
