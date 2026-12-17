import React from 'react';
import { PAYMENT_TYPES } from '../../utils/payment';

const SELECTED = {
  PAID: { border: '#059669', bg: '#ecfdf5', color: '#047857', chip: '#059669' },
  TO_PAY: { border: '#d97706', bg: '#fffbeb', color: '#b45309', chip: '#d97706' },
  CREDIT: { border: '#0284c7', bg: '#f0f9ff', color: '#0369a1', chip: '#0284c7' },
  GPAY: { border: '#2563eb', bg: '#eff6ff', color: '#1d4ed8', chip: '#2563eb' }
};

const PaymentTypeCards = ({ value, onChange }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 8 }}>
    {PAYMENT_TYPES.map((t) => {
      const selected = value === t.id;
      const theme = SELECTED[t.id];
      return (
        <button
          key={t.id}
          type="button"
          onClick={() => onChange(t.id)}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '10px 6px',
            borderRadius: 8,
            border: selected ? `2px solid ${theme.border}` : '1.5px solid #cbd5e1',
            background: selected ? theme.bg : '#ffffff',
            cursor: 'pointer',
            boxShadow: selected ? `0 2px 8px ${theme.border}26` : 'none'
          }}
        >
          <span style={{ fontSize: '1.25rem' }}>{t.emoji}</span>
          <span style={{ fontWeight: 800, fontSize: '0.82rem', color: selected ? theme.color : '#1e293b', marginTop: 2, textAlign: 'center' }}>
            {t.label}
          </span>
          <span style={{ fontSize: '0.65rem', color: '#64748b' }}>{t.hint}</span>
          {selected && (
            <span style={{ marginTop: 4, fontSize: '0.65rem', background: theme.chip, color: '#fff', padding: '1px 7px', borderRadius: 10, fontWeight: 700 }}>
              ✓ Selected
            </span>
          )}
        </button>
      );
    })}
  </div>
);

export default PaymentTypeCards;
