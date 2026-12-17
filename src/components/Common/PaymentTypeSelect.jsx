import React from 'react';
import { PAYMENT_TYPES } from '../../utils/payment';

const PaymentTypeSelect = ({ value, onChange, includeAll = false, style }) => (
  <select
    className="form-control"
    style={style}
    value={value}
    onChange={(e) => onChange(e.target.value)}
  >
    {includeAll && <option value="ALL">All Payments</option>}
    {PAYMENT_TYPES.map((t) => (
      <option key={t.id} value={t.id}>{t.label}</option>
    ))}
  </select>
);

export default PaymentTypeSelect;
