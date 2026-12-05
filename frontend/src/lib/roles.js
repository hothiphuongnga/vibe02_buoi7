export const HOME_BY_ROLE = {
  admin: '/orders',
  manager: '/orders',
  cashier: '/checkout',
  barista: '/barista',
};

export const NAV_ITEMS = [
  { href: '/checkout', label: 'Bán hàng', roles: ['cashier', 'manager', 'admin'] },
  { href: '/barista', label: 'Quầy pha', roles: ['barista', 'manager', 'admin'] },
  { href: '/orders', label: 'Lịch sử & doanh thu', roles: ['manager', 'admin'] },
  { href: '/admin/products', label: 'Sản phẩm', roles: ['admin'] },
];

export const ROLE_LABEL = { admin: 'Chủ quán', manager: 'Quản lý', cashier: 'Thu ngân', barista: 'Pha chế' };
