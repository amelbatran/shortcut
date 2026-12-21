'use server';

import { redirect } from 'next/navigation';
import { shopSignupSchema } from '@shortcut/core';
import { getCurrentUser } from '@/server/session';
import { signupShop } from '@/server/vendor';
import { safely, str, type ActionState } from '@/lib/actions';

export async function signupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let shopId = '';
  const result = await safely(async () => {
    const input = shopSignupSchema.parse({
      name: str(fd, 'name'), addressLine: str(fd, 'addressLine'), city: str(fd, 'city'), postalCode: str(fd, 'postalCode'),
      country: str(fd, 'country') || 'US', timezone: str(fd, 'timezone'), phone: str(fd, 'phone'), description: str(fd, 'description'),
    });
    shopId = (await signupShop(await getCurrentUser(), { ...input, ownerCuts: fd.get('ownerCuts') === 'on' })).id;
  });
  if (result.error) return result;
  redirect(`/dashboard/${shopId}/services?welcome=1`);
}
