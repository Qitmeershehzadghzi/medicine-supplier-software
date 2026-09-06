export const ROLES = {
  ADMIN: 'admin',
  BILLER: 'biller',
  WAREHOUSE: 'warehouse',
  DELIVERY: 'delivery'
};

export const PAYMENT_MODES = {
  CASH: 'cash',
  CREDIT: 'credit',
  CHEQUE: 'cheque',
  ONLINE: 'online'
};

export const TRANSACTION_TYPES = {
  SALE: 'sale',
  PURCHASE: 'purchase',
  PAYMENT_IN: 'payment_in',
  PAYMENT_OUT: 'payment_out',
  SALES_RETURN: 'sales_return',
  PURCHASE_RETURN: 'purchase_return',
  ADJUSTMENT: 'adjustment'
};

export const RETURN_TYPES = {
  SALES_RETURN: 'sales_return',
  PURCHASE_RETURN: 'purchase_return'
};

export const DELIVERY_STATUSES = {
  PENDING: 'pending',
  DISPATCHED: 'dispatched',
  DELIVERED: 'delivered',
  PARTIAL: 'partial',
  CANCELLED: 'cancelled'
};

export const MEDICINE_CATEGORIES = [
  'Tablets',
  'Capsules',
  'Syrups & Suspensions',
  'Injections',
  'Ointments & Creams',
  'Eye & Ear Drops',
  'Drops',
  'Syrups',
  'Powders',
  'Infusions / IV Fluids',
  'Inhalers & Sprays',
  'Sachets',
  'Suppositories'
];
