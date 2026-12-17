import React, { useEffect, useState } from 'react';
import { api } from '../../api/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  CheckCircle2, Search, Printer, Eye, Phone, Truck, ShieldAlert, X, Package,
  Calendar, MapPin, User
} from 'lucide-react';
import PaymentTypeSelect from '../Common/PaymentTypeSelect';
import PaymentBadge from '../Common/PaymentBadge';
import { paymentLabel, matchesPaymentFilter, getPaymentType } from '../../utils/payment';

const formatDateIN = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTimeIN = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

const DeliveredOrdersView = () => {
  const { hasPermission } = useAuth();
  const { showToast } = useToast();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const todayStr = new Date().toISOString().split('T')[0];
  const [filterMode, setFilterMode] = useState('all');
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [selected, setSelected] = useState(null);

  const canView = hasPermission('orders', 'view');

  useEffect(() => {
    loadDelivered();
  }, [filterMode, startDate, endDate, paymentFilter]);

  const loadDelivered = async () => {
    setLoading(true);
    try {
      const params = {
        delivery_status: 'DELIVERED',
        search: search.trim() || undefined,
        limit: 1000,
        offset: 0
      };

      const res = await api.getOrders(params);
      if (res.success) {
        const dayOf = (value) => (value ? String(value).slice(0, 10) : '');
        let next = res.orders || [];
        if (filterMode === 'date' && (startDate || endDate)) {
          const from = startDate || endDate;
          const to = endDate || startDate;
          next = next.filter((o) => {
            const d = dayOf(o.delivery_date) || dayOf(o.booking_date);
            return d >= from && d <= to;
          });
        }
        if (paymentFilter !== 'ALL') {
          next = next.filter((o) => matchesPaymentFilter(o, paymentFilter));
        }
        setOrders(next);
      }
    } catch (err) {
      console.error('Failed to load delivered orders:', err);
      showToast(err.message || 'Failed to load delivered orders', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    loadDelivered();
  };

  const handlePrintList = () => {
    if (!hasPermission('orders', 'edit') && !hasPermission('reports', 'edit')) {
      showToast('You do not have permission to print this list.', 'error');
      return;
    }
    window.print();
  };

  const totalFreight = orders.reduce((sum, o) => sum + (parseFloat(o.total_amount) || 0), 0);
  const totalPieces = orders.reduce((sum, o) => sum + (parseInt(o.pieces, 10) || 0), 0);
  const paidCount = orders.filter((o) => getPaymentType(o) === 'PAID').length;
  const toPayCount = orders.filter((o) => getPaymentType(o) === 'TO_PAY').length;
  const creditCount = orders.filter((o) => getPaymentType(o) === 'CREDIT').length;
  const gpayCount = orders.filter((o) => getPaymentType(o) === 'GPAY').length;

  if (!canView) {
    return (
      <div className="card" style={{ padding: '60px 20px', textAlign: 'center', maxWidth: '600px', margin: '40px auto' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <ShieldAlert size={36} />
        </div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>Access Denied</h2>
        <p style={{ color: '#64748b' }}>You do not have permission to view delivered orders.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="no-print" style={{ background: '#fff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 'clamp(16px, 3vw, 22px)', marginBottom: 18 }}>
        <div className="flex items-center gap-2" style={{ marginBottom: 14 }}>
          <CheckCircle2 size={18} color="#059669" />
          <h3 style={{ fontSize: '1.15rem', color: 'var(--primary-dark)' }}>Delivered Orders Only</h3>
        </div>
        <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: 14 }}>
          This page lists parcels that have already been marked as delivered. Booked, in-transit and cancelled orders stay on Orders &amp; Tracking.
        </p>

        <form onSubmit={handleSearch} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10, marginBottom: 14 }}>
          <div className="form-group" style={{ marginBottom: 0, width: 180, flex: '0 0 180px' }}>
            <label className="form-label">Search</label>
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: '#94a3b8' }} />
              <input
                className="form-control"
                style={{ paddingLeft: 30 }}
                placeholder="LR / name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group" style={{ marginBottom: 0, minWidth: 150 }}>
            <label className="form-label">Payment</label>
            <PaymentTypeSelect
              includeAll
              value={paymentFilter}
              onChange={setPaymentFilter}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Show</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setFilterMode('all')}
                style={{
                  background: filterMode === 'all' ? '#059669' : '#fff',
                  color: filterMode === 'all' ? '#fff' : '#0f172a',
                  border: filterMode === 'all' ? '1px solid #047857' : '1px solid #e2e8f0'
                }}
              >
                All
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setFilterMode('date')}
                style={{
                  background: filterMode === 'date' ? '#059669' : '#fff',
                  color: filterMode === 'date' ? '#fff' : '#0f172a',
                  border: filterMode === 'date' ? '1px solid #047857' : '1px solid #e2e8f0'
                }}
              >
                By Date
              </button>
            </div>
          </div>
          {filterMode === 'date' && (
            <>
              <div className="form-group" style={{ marginBottom: 0, width: 160 }}>
                <label className="form-label">From Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ marginBottom: 0, width: 160 }}>
                <label className="form-label">To Date</label>
                <input
                  type="date"
                  className="form-control"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </>
          )}
        </form>

        <div className="flex items-center gap-3 flex-wrap">
          <button className="btn btn-primary" type="button" onClick={loadDelivered} disabled={loading}>
            <Search size={15} />
            <span>Search / Refresh</span>
          </button>
          <button className="btn btn-outline" onClick={handlePrintList}>
            <Printer size={15} />
            <span>Print List</span>
          </button>
        </div>
      </div>

      <div className="stats-grid no-print" style={{ marginBottom: 18 }}>
        <div className="stat-card" style={{ padding: 16 }}>
          <div className="stat-card-info">
            <h4>Delivered In View</h4>
            <div className="stat-val" style={{ fontSize: '1.4rem', color: '#059669' }}>{orders.length}</div>
          </div>
          <div className="stat-card-icon" style={{ background: '#ecfdf5', color: '#059669' }}>
            <CheckCircle2 size={22} />
          </div>
        </div>
        <div className="stat-card" style={{ padding: 16 }}>
          <div className="stat-card-info">
            <h4>Pieces Delivered</h4>
            <div className="stat-val" style={{ fontSize: '1.4rem' }}>{totalPieces}</div>
          </div>
          <div className="stat-card-icon" style={{ background: '#eff6ff', color: '#2563eb' }}>
            <Package size={22} />
          </div>
        </div>
        <div className="stat-card" style={{ padding: 16 }}>
          <div className="stat-card-info">
            <h4>Freight Value</h4>
            <div className="stat-val" style={{ fontSize: '1.4rem' }}>₹{totalFreight.toLocaleString()}</div>
          </div>
        </div>
        <div className="stat-card" style={{ padding: 16 }}>
          <div className="stat-card-info">
            <h4>Paid / To Pay / Credit / GPay</h4>
            <div className="stat-val" style={{ fontSize: '1.05rem', fontWeight: 800 }}>{paidCount} / {toPayCount} / {creditCount} / {gpayCount}</div>
          </div>
        </div>
      </div>

      <div className="print-only" style={{ marginBottom: 12, borderBottom: '2px solid #000', paddingBottom: 8 }}>
        <div style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.35rem', margin: 0 }}>ES TRANSPORTERS | IGR QUICK PARCEL SERVICE</h2>
          <div style={{ fontWeight: 800 }}>DELIVERED ORDERS</div>
          <div style={{ fontSize: '0.8rem' }}>
            {filterMode === 'date' && startDate && endDate && startDate === endDate
              ? `Date: ${formatDateIN(startDate)}`
              : filterMode === 'date' && (startDate || endDate)
                ? `${formatDateIN(startDate || endDate)} to ${formatDateIN(endDate || startDate)}`
                : 'All delivered orders'}
            {paymentFilter !== 'ALL' ? ` • Payment: ${paymentLabel(paymentFilter)}` : ''}
          </div>
        </div>
      </div>

      <div className="table-card">
        <div className="table-header no-print">
          <h3 style={{ fontSize: '1.1rem', color: 'var(--primary-dark)' }}>
            {orders.length} delivered consignment{orders.length === 1 ? '' : 's'}
          </h3>
        </div>
        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 40 }}>SL</th>
                <th>LR No</th>
                <th>Booked</th>
                <th>Delivered On</th>
                <th>Sender ➔ Receiver</th>
                <th>Route</th>
                <th>Pcs</th>
                <th>Payment</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
                <th>Driver</th>
                <th className="no-print" style={{ textAlign: 'center' }}>View</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: 32 }}>Loading delivered orders...</td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={11} style={{ textAlign: 'center', padding: 36, color: 'var(--text-muted)' }}>
                    No delivered orders found for the selected dates.
                  </td>
                </tr>
              ) : (
                orders.map((o, idx) => (
                  <tr key={o.id}>
                    <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                    <td><strong style={{ color: 'var(--primary-dark)' }}>#{o.lr_number}</strong></td>
                    <td>{formatDateIN(o.booking_date)}</td>
                    <td>{formatDateTimeIN(o.delivery_date)}</td>
                    <td>
                      <strong>{o.sender_name}</strong> ➔ <strong>{o.receiver_name}</strong>
                    </td>
                    <td>{o.from_station} ➔ {o.to_station}</td>
                    <td>{o.pieces}</td>
                    <td>
                      <PaymentBadge order={o} />
                    </td>
                    <td style={{ textAlign: 'right' }}><strong>₹{Number(o.total_amount || 0).toLocaleString()}</strong></td>
                    <td>{o.driver_name || '—'}</td>
                    <td className="no-print" style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setSelected(o)}
                        title="View details"
                      >
                        <Eye size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {orders.length > 0 && (
              <tfoot>
                <tr style={{ fontWeight: 800, background: '#f8fafc' }}>
                  <td colSpan={6} style={{ textAlign: 'right' }}>TOTAL</td>
                  <td>{totalPieces}</td>
                  <td></td>
                  <td style={{ textAlign: 'right', color: '#15803d' }}>₹{totalFreight.toLocaleString()}</td>
                  <td colSpan={2}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {selected && (
        <div className="modal-overlay no-print" onClick={() => setSelected(null)}>
          <div className="modal-box" style={{ maxWidth: 720 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ background: 'linear-gradient(135deg, #047857, #059669)' }}>
              <div>
                <h3 style={{ margin: 0 }}>LR #{selected.lr_number}</h3>
                <span style={{ fontSize: '0.775rem', color: '#d1fae5' }}>Delivered consignment details</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="badge badge-delivered" style={{ background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0' }}>
                  <CheckCircle2 size={12} /> DELIVERED
                </span>
                <button type="button" className="modal-close" onClick={() => setSelected(null)} aria-label="Close">
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="modal-body">
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10, marginBottom: 16 }}>
                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 10, padding: '12px 14px' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Delivered On</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#065f46' }}>
                    <Calendar size={14} />
                    {formatDateTimeIN(selected.delivery_date)}
                  </div>
                </div>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Booked On</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#0f172a' }}>
                    <Calendar size={14} />
                    {formatDateIN(selected.booking_date)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '10px 14px', marginBottom: 16, fontWeight: 800, color: '#1e3a8a' }}>
                <MapPin size={16} />
                {selected.from_station} <span style={{ color: '#64748b' }}>➔</span> {selected.to_station}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12, marginBottom: 16 }}>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#fff' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Sender</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                    <User size={14} /> {selected.sender_name}
                  </div>
                  {selected.sender_phone ? (
                    <a href={`tel:${selected.sender_phone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#2563eb', fontSize: '0.85rem', fontWeight: 600 }}>
                      <Phone size={13} /> {selected.sender_phone}
                    </a>
                  ) : (
                    <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>No phone</span>
                  )}
                </div>
                <div style={{ border: '1px solid #e2e8f0', borderRadius: 10, padding: 14, background: '#fff' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Receiver</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, color: '#0f172a', marginBottom: 6 }}>
                    <User size={14} /> {selected.receiver_name}
                  </div>
                  {selected.receiver_phone ? (
                    <a href={`tel:${selected.receiver_phone}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#2563eb', fontSize: '0.85rem', fontWeight: 600 }}>
                      <Phone size={13} /> {selected.receiver_phone}
                    </a>
                  ) : (
                    <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>No phone</span>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 12, marginBottom: 16 }}>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>Cargo</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800, fontSize: '1.05rem' }}>
                    <Package size={16} color="#2563eb" /> {selected.pieces} Pcs • {selected.weight_kg || 0} Kg
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#475569', marginTop: 4 }}>{selected.description || 'Goods'}</div>
                </div>
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: 14 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#047857', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 6 }}>Payment</div>
                  <div style={{ fontWeight: 900, fontSize: '1.2rem', color: '#15803d' }}>₹{Number(selected.total_amount || 0).toLocaleString()}</div>
                  <div style={{ fontSize: '0.8rem', color: '#166534', marginTop: 4 }}>
                    <PaymentBadge order={selected} />
                  </div>
                </div>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 10, padding: '12px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 8, background: '#eff6ff', color: '#2563eb', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Truck size={18} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 800, fontFamily: 'monospace' }}>{selected.vehicle_no || selected.driver_vehicle || 'No vehicle'}</div>
                    <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{selected.driver_name || 'Driver not recorded'}</div>
                  </div>
                </div>
                {selected.driver_phone && (
                  <a href={`tel:${selected.driver_phone}`} className="btn btn-outline btn-sm" style={{ color: '#0284c7', borderColor: '#bae6fd' }}>
                    <Phone size={13} /> Call Driver
                  </a>
                )}
              </div>

              {selected.remarks && (
                <div style={{ marginTop: 16, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 14, fontSize: '0.875rem' }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#92400e', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 4 }}>Remarks</div>
                  {selected.remarks}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeliveredOrdersView;
