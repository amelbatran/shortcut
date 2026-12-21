import { shopSignupSchema } from '@shortcut/core';
import { z } from 'zod';
import { route } from '@/server/api';
import { membershipsOf, requireUser } from '@/server/access';
import { signupShop } from '@/server/vendor';

export const GET = route(async ({ user }) => ({ memberships: await membershipsOf(requireUser(user).id) }));

export const POST = route(async ({ user, body }) => ({
  shop: await signupShop(user, await body(shopSignupSchema.extend({ ownerCuts: z.boolean().optional() }))),
}));
