const fail = (message) => { throw Object.assign(new Error(message), { statusCode: 400 }); };
export const nonNegative = (value, label, fallback = 0) => {
  const number = Number(value ?? fallback);
  if (!Number.isFinite(number) || number < 0) fail(`${label} must be a finite, non-negative number`);
  return number;
};
export const wholeQuantity = (value, label) => {
  const number = nonNegative(value, label);
  if (!Number.isSafeInteger(number)) fail(`${label} must be a whole number`);
  return number;
};
export const percentage = (value, label = 'Discount') => {
  const number = nonNegative(value, label);
  if (number > 100) fail(`${label} cannot exceed 100%`);
  return number;
};
export const validatePayment = (mode, paid, total) => {
  if (!['cash', 'credit', 'cheque', 'online', 'bank_transfer'].includes(mode)) fail('Invalid payment mode');
  const amount = nonNegative(paid, 'Paid amount');
  if (amount > total) fail('Paid amount cannot exceed bill total');
  return amount;
};
export const validateItems = (items) => {
  if (!Array.isArray(items) || !items.length || items.some(item => !item || typeof item !== 'object')) {
    fail('Bill must contain at least one valid medicine item');
  }
};

export const purchaseLineAmounts = (boxes, bonusBoxes, rate, tradePercent = 0, cashPercent = 0) => {
  const quantity = wholeQuantity(boxes, 'Boxes');
  const bonus = wholeQuantity(bonusBoxes, 'Bonus boxes');
  if (quantity + bonus <= 0) fail('Purchase quantity must be positive');
  const gross = quantity * nonNegative(rate, 'Cost price');
  const tradeDiscount = gross * percentage(tradePercent) / 100;
  const cashDiscount = (gross - tradeDiscount) * percentage(cashPercent) / 100;
  const net = Math.round((gross - tradeDiscount - cashDiscount) * 100) / 100;
  return { gross, discount: gross - net, net, effectiveCost: net / (quantity + bonus) };
};
