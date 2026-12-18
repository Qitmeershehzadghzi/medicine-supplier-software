export const workspacePaths = Object.freeze({
  overview: '/home',
  billing: '/billing',
  sales: '/invoices',
  purchases: '/stock/receive',
  inventory: '/stock',
  expiry: '/stock/expiry',
  warehouse: '/stock/warehouse',
  delivery: '/delivery',
  fast_slow: '/stock/movement',
  master_medicine: '/medicines',
  master_store: '/stores',
  master_company: '/companies',
  payments: '/payments/receive',
  supplier_payment: '/payments/supplier',
  collections: '/collections',
  returns: '/returns',
  statements: '/statements',
  customer_report: '/reports/customers',
  sales_report: '/reports/sales',
  purchase_report: '/reports/purchases',
  aging: '/reports/aging',
  expenses: '/expenses',
  profit: '/reports/profit',
  monthly_activity: '/reports/monthly',
  users: '/settings/staff',
  import: '/settings/import',
  backups: '/settings/backups',
  audit: '/settings/audit',
  settings: '/settings/business'
});

const screensByPath = new Map(Object.entries(workspacePaths).map(([key, path]) => [path, key]));
const staffScreens = {
  operator: new Set(['overview', 'billing', 'sales', 'purchases', 'payments']),
  salesman: new Set(['overview', 'sales', 'collections'])
};

export function screenForPath(pathname, role) {
  const screen = screensByPath.get(pathname.replace(/\/$/, ''));
  return screen && (role === 'owner' ? screen !== 'collections' : staffScreens[role]?.has(screen)) ? screen : null;
}

export function nextWorkspacePath(value, role) {
  if (typeof value !== 'string' || !value.startsWith('/')) return workspacePaths.overview;
  return screenForPath(value.split(/[?#]/, 1)[0], role) ? value : workspacePaths.overview;
}
