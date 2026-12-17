export const PAYMENT_TYPES = [
  { id: 'PAID', label: 'Paid', badge: 'badge-paid', emoji: '💵', hint: 'Prepaid' },
  { id: 'TO_PAY', label: 'To Pay', badge: 'badge-topay', emoji: '⏳', hint: 'Collect on delivery' },
  { id: 'CREDIT', label: 'Credit', badge: 'badge-credit', emoji: '📒', hint: 'Credit bill' },
  { id: 'GPAY', label: 'GPay (Online)', badge: 'badge-out-for-delivery', emoji: '📱', hint: 'Paid online' }
];

export const getPaymentType = (order = {}) => {
  const method = String(order.payment_method || '').toUpperCase();
  const mode = String(order.payment_mode || '').toUpperCase();
  const status = String(order.payment_status || '').toUpperCase();

  if (method === 'UPI' || method === 'GPAY') return 'GPAY';
  if (mode === 'CREDIT' || method === 'CREDIT') return 'CREDIT';
  if (mode === 'TO_PAY' || (status === 'UNPAID' && mode !== 'PAID')) return 'TO_PAY';
  if (mode === 'PAID' || status === 'PAID') return 'PAID';
  return 'TO_PAY';
};

export const paymentTypeToFields = (type) => {
  switch (type) {
    case 'PAID':
      return { payment_mode: 'PAID', payment_status: 'PAID', payment_method: 'CASH' };
    case 'GPAY':
      return { payment_mode: 'PAID', payment_status: 'PAID', payment_method: 'UPI' };
    case 'CREDIT':
      return { payment_mode: 'CREDIT', payment_status: 'UNPAID', payment_method: 'CREDIT' };
    case 'TO_PAY':
    default:
      return { payment_mode: 'TO_PAY', payment_status: 'UNPAID', payment_method: 'CASH' };
  }
};

export const paymentLabel = (typeOrOrder) => {
  const type = typeof typeOrOrder === 'string' ? typeOrOrder : getPaymentType(typeOrOrder || {});
  return PAYMENT_TYPES.find((t) => t.id === type)?.label || 'To Pay';
};

export const paymentMeta = (typeOrOrder) => {
  const type = typeof typeOrOrder === 'string' ? typeOrOrder : getPaymentType(typeOrOrder || {});
  return PAYMENT_TYPES.find((t) => t.id === type) || PAYMENT_TYPES[1];
};

export const matchesPaymentFilter = (order, filter) => {
  if (!filter || filter === 'ALL') return true;
  return getPaymentType(order) === filter;
};
