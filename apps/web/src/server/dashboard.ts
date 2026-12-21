import 'server-only';
import { notFound, redirect } from 'next/navigation';
import { AppError } from './errors';
import { getCurrentUser } from './session';
import { getShopForStaff } from './vendor';
import { membershipsOf } from './access';

/** Loads the signed-in staff member and their shop, or redirects/404s. */
export async function loadDashboard(shopId: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/dashboard/${shopId}`);
  if (!/^[0-9a-f-]{36}$/i.test(shopId)) notFound();
  try {
    const { shop, membership, policy } = await getShopForStaff(user, shopId);
    const memberships = await membershipsOf(user.id);
    return { user, shop, membership, policy, memberships };
  } catch (e) {
    if (e instanceof AppError && (e.code === 'forbidden' || e.code === 'not_found')) notFound();
    throw e;
  }
}
