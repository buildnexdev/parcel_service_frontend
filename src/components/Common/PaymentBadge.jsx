import React from 'react';
import { paymentMeta } from '../../utils/payment';

const PaymentBadge = ({ order }) => {
  const meta = paymentMeta(order);
  return (
    <span className={`badge ${meta.badge}`}>
      <span className="badge-dot"></span>
      <span>{meta.label}</span>
    </span>
  );
};

export default PaymentBadge;
