export const SHOP_ROLES = ['owner', 'manager', 'barber'] as const;
export type ShopRole = (typeof SHOP_ROLES)[number];

export type ShopAction =
  | 'shop.view'
  | 'shop.edit'
  | 'services.manage'
  | 'staff.manage'
  | 'hours.manage_all'
  | 'hours.manage_own'
  | 'bookings.view_all'
  | 'bookings.view_own'
  | 'bookings.manage_all'
  | 'bookings.manage_own'
  | 'billing.manage';

const GRANTS: Record<ShopRole, ShopAction[]> = {
  owner: [
    'shop.view', 'shop.edit', 'services.manage', 'staff.manage', 'hours.manage_all', 'hours.manage_own',
    'bookings.view_all', 'bookings.view_own', 'bookings.manage_all', 'bookings.manage_own', 'billing.manage',
  ],
  manager: [
    'shop.view', 'services.manage', 'staff.manage', 'hours.manage_all', 'hours.manage_own',
    'bookings.view_all', 'bookings.view_own', 'bookings.manage_all', 'bookings.manage_own',
  ],
  barber: ['shop.view', 'hours.manage_own', 'bookings.view_own', 'bookings.manage_own'],
};

export function can(role: ShopRole, action: ShopAction): boolean {
  return GRANTS[role].includes(action);
}
