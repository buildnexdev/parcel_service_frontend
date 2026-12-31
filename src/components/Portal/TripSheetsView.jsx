import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  ClipboardList, Printer, RefreshCw, MapPin, ShieldAlert, Fuel, Wallet, Save, Plus, AlertTriangle, X
} from 'lucide-react';
import { TRIP_ROUTES, getTripRoute } from '../../utils/tripRoutes';
import { loadTripSheet, createTripSheet, saveTripSheet, removeOrderFromTripSheet } from '../../utils/tripSheetService';

const STATION_SHORT = {
  Karaikal: 'KKL',
  Pondicherry: 'PONDY',
  Puducherry: 'PONDY',
  Cuddalore: 'CUD',
  Chidambaram: 'CDM',
  Parangipettai: 'PGP',
  Sirkali: 'SRK',
  Mayiladuthurai: 'MYL',
  Nagore: 'NGR',
  Nagapattinam: 'NGP',
  Thiruvarur: 'TVR',
  Thiruthuraipoondi: 'TTP',
  Vedaranyam: 'VDM'
};

const RUN_SHEET_ROWS = 20;
const OTHER_BOOKING_ROWS = 8;
const DESC_ROWS = 10;

const DENOMS = [
  { id: 'n2000', value: 2000, label: '2000' },
  { id: 'n500', value: 500, label: '500' },
  { id: 'n200', value: 200, label: '200' },
  { id: 'n100', value: 100, label: '100' },
  { id: 'n50', value: 50, label: '50' },
  { id: 'n20', value: 20, label: '20' },
  { id: 'n10', value: 10, label: '10' },
  { id: 'coins', value: 1, label: 'Coins' }
];

const emptyDenom = () => DENOMS.reduce((acc, d) => ({ ...acc, [d.id]: '' }), {});

const shortStation = (name) => {
  if (!name) return '';
  if (STATION_SHORT[name]) return STATION_SHORT[name];
  const found = Object.keys(STATION_SHORT).find((k) => k.toLowerCase() === String(name).toLowerCase());
  return found ? STATION_SHORT[found] : String(name).slice(0, 8).toUpperCase();
};

const formatDateIN = (value) => {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy}`;
};

const money = (n) => {
  const val = Number(n);
  if (!val) return '';
  return val % 1 === 0 ? String(val) : val.toFixed(2);
};

const num = (v) => parseFloat(v) || 0;

const padRows = (items, count) => {
  const rows = [...items];
  while (rows.length < count) rows.push(null);
  return rows.slice(0, count);
};

const isUdOrder = (order) => String(order?.delivery_status || '').toUpperCase() === 'UNDELIVERED';

const classifyPaymentBucket = (order) => {
  if (isUdOrder(order)) return 'ud';
  const method = String(order.payment_method || '').toUpperCase();
  const mode = String(order.payment_mode || '').toUpperCase();
  const status = String(order.payment_status || '').toUpperCase();
  if (mode === 'CREDIT' || method === 'CREDIT') return 'credit';
  if (method === 'UPI' || method === 'GPAY') return 'gpay';
  if (mode === 'TO_PAY' || (status !== 'PAID' && mode !== 'PAID' && mode !== 'CREDIT')) return 'ondly';
  return 'paid';
};

const buildTotals = (ordersInput) => {
  const orders = ordersInput || [];

  let paid = 0;
  let credit = 0;
  let gpay = 0;
  let ondly = 0;
  let undelivered = 0;
  let totalPieces = 0;
  let totalFreight = 0;

  const classified = orders.map((o) => {
    const amt = parseFloat(o.total_amount) || 0;
    const pcs = parseInt(o.pieces, 10) || 0;
    const bucket = classifyPaymentBucket(o);
    totalPieces += pcs;
    totalFreight += amt;
    if (bucket === 'ud') undelivered += amt;
    else if (bucket === 'paid') paid += amt;
    else if (bucket === 'credit') credit += amt;
    else if (bucket === 'gpay') gpay += amt;
    else ondly += amt;
    return { ...o, payment_bucket: bucket };
  });

  return {
    orders: classified,
    totals: {
      totalBills: classified.length,
      totalPieces,
      totalFreight,
      paid,
      credit,
      gpay,
      ondly,
      toPay: ondly,
      undelivered
    }
  };
};

const TripSheetsView = () => {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();

  const [tripType, setTripType] = useState('pondy');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [driverId, setDriverId] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [staffName, setStaffName] = useState(user?.name || '');
  const [tripNo, setTripNo] = useState('');
  const [openingKm, setOpeningKm] = useState('');
  const [closingKm, setClosingKm] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sheetExists, setSheetExists] = useState(false);
  const [suggestedOrders, setSuggestedOrders] = useState([]);
  const [sheet, setSheet] = useState(null);
  const [settlement, setSettlement] = useState({
    diesel: '',
    municipality: '',
    checkPost: '',
    paid: '',
    credit: '',
    gpay: '',
    undelivered: '',
    ondly: '',
    others: ''
  });
  const [denoms, setDenoms] = useState(emptyDenom);
  const [descRows, setDescRows] = useState(Array.from({ length: DESC_ROWS }, () => ({ description: '', amount: '', remarks: '' })));
  const [orderToRemove, setOrderToRemove] = useState(null);
  const [removing, setRemoving] = useState(false);

  const canView = hasPermission('reports', 'view') || hasPermission('orders', 'view');
  const canPrint = hasPermission('reports', 'edit') || hasPermission('orders', 'edit') || user?.role === 'admin';
  const canSave = hasPermission('orders', 'view') || hasPermission('reports', 'view') || user?.role === 'admin';
  const routeMeta = getTripRoute(tripType);

  useEffect(() => {
    loadDrivers();
  }, []);

  useEffect(() => {
    loadSheet();
  }, [tripType, date]);

  const loadDrivers = async () => {
    try {
      const res = await api.getDrivers();
      if (res.success) setDrivers(res.drivers || []);
    } catch (err) {
      console.warn('Failed to load drivers for trip sheet:', err);
    }
  };

  const applySheetFields = (nextSheet, totals) => {
    if (nextSheet) {
      setDriverId(nextSheet.driver_id ? String(nextSheet.driver_id) : (nextSheet.driver?.id ? String(nextSheet.driver.id) : ''));
      setStaffName(nextSheet.staff_name || user?.name || '');
      setTripNo(nextSheet.trip_no || '');
      setOpeningKm(nextSheet.opening_km != null && nextSheet.opening_km !== '' ? String(nextSheet.opening_km) : '');
      setClosingKm(nextSheet.closing_km != null && nextSheet.closing_km !== '' ? String(nextSheet.closing_km) : '');
      if (nextSheet.settlement && Object.keys(nextSheet.settlement).length) {
        setSettlement((prev) => {
          const mapped = { ...prev, ...Object.fromEntries(Object.entries(nextSheet.settlement).map(([k, v]) => [k, v == null ? '' : String(v)])) };
          if (totals?.undelivered && !mapped.undelivered) mapped.undelivered = String(totals.undelivered);
          return mapped;
        });
      } else if (totals) {
        setSettlement((prev) => ({
          ...prev,
          paid: totals.paid ? String(totals.paid) : prev.paid,
          credit: totals.credit ? String(totals.credit) : prev.credit,
          gpay: totals.gpay ? String(totals.gpay) : prev.gpay,
          ondly: totals.ondly ? String(totals.ondly) : prev.ondly,
          undelivered: totals.undelivered ? String(totals.undelivered) : prev.undelivered
        }));
      }
      if (nextSheet.denoms && Object.keys(nextSheet.denoms).length) setDenoms((prev) => ({ ...prev, ...nextSheet.denoms }));
      if (Array.isArray(nextSheet.desc_rows) && nextSheet.desc_rows.length) {
        const mapped = Array.from({ length: DESC_ROWS }, () => ({ description: '', amount: '', remarks: '' }));
        nextSheet.desc_rows.slice(0, DESC_ROWS).forEach((row, i) => { mapped[i] = { description: '', amount: '', remarks: '', ...row }; });
        setDescRows(mapped);
      }
    } else if (totals) {
      setSettlement({
        diesel: '',
        municipality: '',
        checkPost: '',
        paid: totals.paid ? String(totals.paid) : '',
        credit: totals.credit ? String(totals.credit) : '',
        gpay: totals.gpay ? String(totals.gpay) : '',
        undelivered: totals.undelivered ? String(totals.undelivered) : '',
        ondly: totals.ondly ? String(totals.ondly) : '',
        others: ''
      });
    }
  };

  const loadSheet = async () => {
    setLoading(true);
    try {
      const res = await loadTripSheet(date, tripType);
      setSheetExists(!!res.exists);
      setSuggestedOrders(res.suggested_orders || []);
      if (res.addedCarryover) {
        showToast(`${res.addedCarryover} undelivered (UD) parcel(s) added from the previous trip sheet.`, 'success');
      }
      if (res.exists && res.sheet) {
        const built = buildTotals(res.sheet.orders || []);
        setSheet({ ...res.sheet, orders: built.orders, totals: res.sheet.totals || built.totals });
        applySheetFields(res.sheet, res.sheet.totals || built.totals);
      } else {
        const built = buildTotals(res.suggested_orders || []);
        setSheet({
          sheet_date: date,
          route_type: tripType,
          orders: built.orders,
          totals: built.totals,
          driver: {}
        });
        applySheetFields(null, built.totals);
      }
      if (!staffName && user?.name) setStaffName(user.name);
    } catch (err) {
      console.error('Trip sheet load failed:', err);
      showToast(err.message || 'Failed to load trip sheet', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!canSave) {
      showToast('You do not have permission to create trip sheets.', 'error');
      return;
    }
    if (!driverId) {
      showToast('Select an assigned driver before creating the trip sheet.', 'error');
      return;
    }
    setSaving(true);
    try {
      const selected = drivers.find((d) => String(d.id) === String(driverId));
      const created = await createTripSheet({
        sheet_date: date,
        route_type: tripType,
        driver_id: driverId,
        vehicle_no: selected?.vehicle_no || '',
        staff_name: staffName,
        trip_no: tripNo,
        opening_km: openingKm,
        closing_km: closingKm
      }, suggestedOrders.length ? suggestedOrders : (sheet?.orders || []));
      const built = buildTotals(created.orders || suggestedOrders);
      setSheet({ ...created, orders: built.orders, totals: created.totals || built.totals });
      setSheetExists(true);
      applySheetFields(created, created.totals || built.totals);
      const carry = (created.orders || []).filter((o) => o.source === 'carryover').length;
      showToast(
        carry
          ? `${routeMeta.label} trip sheet created. ${carry} undelivered parcel(s) carried from yesterday.`
          : `${routeMeta.label} trip sheet created and saved.`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Failed to create trip sheet', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!canSave) {
      showToast('You do not have permission to save trip sheets.', 'error');
      return;
    }
    if (!driverId) {
      showToast('Select an assigned driver before saving.', 'error');
      return;
    }
    if (!sheetExists) {
      await handleCreate();
      return;
    }
    setSaving(true);
    try {
      const selected = drivers.find((d) => String(d.id) === String(driverId));
      const saved = await saveTripSheet(sheet, {
        driver_id: driverId,
        vehicle_no: selected?.vehicle_no || sheet.vehicle_no || '',
        staff_name: staffName,
        trip_no: tripNo,
        opening_km: openingKm,
        closing_km: closingKm,
        settlement,
        denoms,
        desc_rows: descRows
      });
      const built = buildTotals(saved.orders || sheet.orders);
      setSheet({ ...saved, orders: built.orders, totals: saved.totals || built.totals });
      showToast(`${routeMeta.label} trip sheet saved for ${date}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save trip sheet', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveOrder = async () => {
    if (!sheetExists || !sheet || !orderToRemove?.id) return;
    setRemoving(true);
    try {
      const next = await removeOrderFromTripSheet(sheet, orderToRemove.id);
      const built = buildTotals(next.orders || []);
      setSheet({ ...next, orders: built.orders, totals: built.totals });
      showToast(`Removed LR #${orderToRemove.lr_number || orderToRemove.id} from this trip sheet.`, 'success');
      setOrderToRemove(null);
    } catch (err) {
      showToast(err.message || 'Failed to remove parcel from trip sheet', 'error');
    } finally {
      setRemoving(false);
    }
  };

  const orders = sheet?.orders || [];
  const totals = sheet?.totals || {};
  const runOrders = orders.slice(0, RUN_SHEET_ROWS);
  const overflowOrders = orders.slice(RUN_SHEET_ROWS);
  const selectedDriver = drivers.find((d) => String(d.id) === String(driverId));
  const driverName = selectedDriver?.name || sheet?.driver?.name || '';
  const totalKm = openingKm !== '' && closingKm !== '' ? Math.max(0, num(closingKm) - num(openingKm)) : '';

  const settlementTotal =
    num(settlement.diesel) +
    num(settlement.municipality) +
    num(settlement.checkPost) +
    num(settlement.paid) +
    num(settlement.credit) +
    num(settlement.gpay) +
    num(settlement.undelivered) +
    num(settlement.ondly) +
    num(settlement.others);

  const collectedAmount = num(settlement.paid) + num(settlement.gpay) + num(settlement.ondly);
  const expenseAmount = num(settlement.diesel) + num(settlement.municipality) + num(settlement.checkPost) + num(settlement.others);
  const balanceAmount = collectedAmount - expenseAmount;

  const denomLines = DENOMS.map((d) => {
    const count = parseInt(denoms[d.id], 10) || 0;
    return { ...d, count, total: d.id === 'coins' ? count : count * d.value };
  });
  const denomGrand = denomLines.reduce((sum, d) => sum + d.total, 0);

  const handlePrint = () => {
    if (!canPrint) {
      showToast('You do not have permission to print trip sheets.', 'error');
      return;
    }
    const style = document.createElement('style');
    style.id = 'trip-sheet-print-page';
    style.textContent = '@page { size: A4 landscape; margin: 7mm; }';
    document.head.appendChild(style);
    document.body.classList.add('printing-trip-sheet');
    window.print();
    showToast('🖨️ Trip sheet (2 pages) sent to printer.', 'success');
    setTimeout(() => {
      document.body.classList.remove('printing-trip-sheet');
      style.remove();
    }, 1000);
  };

  const sheetTitle = routeMeta.printTitle;
  const typeLabel = routeMeta.label;
  const carryCount = (sheet?.orders || []).filter((o) => o.source === 'carryover').length;

  const paymentMark = (order, bucket) => {
    if (!order) return '';
    const current = isUdOrder(order) ? 'ud' : (order.payment_bucket || classifyPaymentBucket(order));
    return current === bucket ? money(order.total_amount) : '';
  };

  const otherBookingRows = useMemo(() => padRows(overflowOrders, OTHER_BOOKING_ROWS), [overflowOrders]);

  if (!canView) {
    return (
      <div className="card" style={{ padding: '60px 20px', textAlign: 'center', maxWidth: '600px', margin: '40px auto' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <ShieldAlert size={36} />
        </div>
        <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', marginBottom: 8 }}>Access Denied: Trip Sheets</h2>
        <p style={{ color: '#64748b' }}>You do not have permission to view delivery run sheets. Ask an administrator for reports access.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="no-print">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 14, marginBottom: 18 }}>
          {TRIP_ROUTES.map((route) => {
            const active = tripType === route.id;
            return (
              <button
                key={route.id}
                type="button"
                className="btn"
                onClick={() => setTripType(route.id)}
                style={{
                  justifyContent: 'flex-start',
                  alignItems: 'flex-start',
                  width: '100%',
                  minWidth: 0,
                  padding: '16px 18px',
                  background: active ? 'linear-gradient(135deg, #1d4ed8, #2563eb)' : '#fff',
                  color: active ? '#fff' : '#0f172a',
                  border: active ? '1px solid #1d4ed8' : '1px solid #e2e8f0',
                  boxShadow: active ? '0 8px 20px rgba(37, 99, 235, 0.28)' : 'none',
                  height: 'auto',
                  whiteSpace: 'normal',
                  overflow: 'hidden'
                }}
              >
                <MapPin size={20} style={{ flexShrink: 0, marginTop: 2 }} />
                <span style={{ textAlign: 'left', minWidth: 0, flex: 1, overflow: 'hidden' }}>
                  <strong style={{ display: 'block', fontSize: '1rem' }}>{route.label}</strong>
                  <span style={{
                    display: 'block',
                    fontSize: '0.75rem',
                    opacity: 0.85,
                    fontWeight: 500,
                    lineHeight: 1.4,
                    marginTop: 4,
                    whiteSpace: 'normal',
                    overflowWrap: 'break-word',
                    wordBreak: 'break-word'
                  }}
                  >
                    {route.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ background: '#fff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 'clamp(16px, 3vw, 22px)', marginBottom: 18 }}>
          <div className="flex items-center gap-2" style={{ marginBottom: 14 }}>
            <ClipboardList size={18} color="var(--primary)" />
            <h3 style={{ fontSize: '1.15rem', color: 'var(--primary-dark)' }}>{sheetTitle}</h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 160px), 1fr))', gap: 12, marginBottom: 16 }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Date</label>
              <input type="date" className="form-control" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Assigned Driver</label>
              <select className="form-control" value={driverId} onChange={(e) => setDriverId(e.target.value)}>
                <option value="">-- Select assigned driver --</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} {d.vehicle_no ? `(${d.vehicle_no})` : ''}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Staff Name</label>
              <input type="text" className="form-control" value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Staff on duty" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">T. No</label>
              <input type="text" className="form-control" value={tripNo} onChange={(e) => setTripNo(e.target.value)} placeholder="Trip number" />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Opening KM</label>
              <input type="number" className="form-control" value={openingKm} onChange={(e) => setOpeningKm(e.target.value)} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Closing KM</label>
              <input type="number" className="form-control" value={closingKm} onChange={(e) => setClosingKm(e.target.value)} />
            </div>
          </div>

          {carryCount > 0 && (
            <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: '0.85rem', fontWeight: 600 }}>
              {carryCount} undelivered parcel{carryCount === 1 ? '' : 's'} carried forward from the previous {routeMeta.label} trip sheet.
            </div>
          )}
          {!sheetExists && (
            <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e40af', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: '0.85rem' }}>
              No trip sheet saved for this date yet. Preview shows today’s bookings plus yesterday’s undelivered parcels. Click <strong>Create Trip Sheet</strong> to save it.
            </div>
          )}
          {sheetExists && (
            <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', borderRadius: 8, padding: '8px 12px', marginBottom: 12, fontSize: '0.85rem', fontWeight: 600 }}>
              Saved trip sheet for {date}. Changes are stored when you click Save Trip Sheet.
            </div>
          )}

          <div className="flex items-center justify-between flex-wrap gap-3">
            <button className="btn btn-outline" onClick={loadSheet} disabled={loading}>
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
              <span>{loading ? 'Loading...' : 'Reload'}</span>
            </button>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {!sheetExists ? (
                <button className="btn btn-primary" onClick={handleCreate} disabled={saving || !canSave}>
                  <Plus size={16} />
                  <span>{saving ? 'Creating...' : 'Create Trip Sheet'}</span>
                </button>
              ) : (
                <button className="btn btn-primary" onClick={handleSave} disabled={saving || !canSave}>
                  <Save size={16} />
                  <span>{saving ? 'Saving...' : 'Save Trip Sheet'}</span>
                </button>
              )}
              <button className="btn btn-accent" onClick={handlePrint}>
                <Printer size={16} />
                <span>Print 2-Page Trip Sheet</span>
              </button>
            </div>
          </div>
        </div>

        <div className="stats-grid" style={{ marginBottom: 18 }}>
          <div className="stat-card" style={{ padding: 16 }}>
            <div className="stat-card-info">
              <h4>Bills / Pieces</h4>
              <div className="stat-val" style={{ fontSize: '1.35rem' }}>{totals.totalBills || 0} / {totals.totalPieces || 0}</div>
            </div>
          </div>
          <div className="stat-card" style={{ padding: 16 }}>
            <div className="stat-card-info">
              <h4>Paid</h4>
              <div className="stat-val" style={{ fontSize: '1.35rem', color: '#16a34a' }}>₹{Number(totals.paid || 0).toLocaleString()}</div>
            </div>
          </div>
          <div className="stat-card" style={{ padding: 16 }}>
            <div className="stat-card-info">
              <h4>To Pay</h4>
              <div className="stat-val" style={{ fontSize: '1.35rem', color: '#ea580c' }}>₹{Number(totals.ondly || 0).toLocaleString()}</div>
            </div>
          </div>
          <div className="stat-card" style={{ padding: 16 }}>
            <div className="stat-card-info">
              <h4>Credit</h4>
              <div className="stat-val" style={{ fontSize: '1.35rem', color: '#0284c7' }}>₹{Number(totals.credit || 0).toLocaleString()}</div>
            </div>
          </div>
          <div className="stat-card" style={{ padding: 16 }}>
            <div className="stat-card-info">
              <h4>GPay (Online)</h4>
              <div className="stat-val" style={{ fontSize: '1.35rem', color: '#7c3aed' }}>₹{Number(totals.gpay || 0).toLocaleString()}</div>
            </div>
          </div>
          <div className="stat-card" style={{ padding: 16 }}>
            <div className="stat-card-info">
              <h4>UD (Undelivered)</h4>
              <div className="stat-val" style={{ fontSize: '1.35rem', color: '#b91c1c' }}>₹{Number(totals.undelivered || 0).toLocaleString()}</div>
            </div>
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 18, marginBottom: 18 }}>
          <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
            <Wallet size={16} color="#0f766e" />
            <h3 style={{ fontSize: '1.05rem' }}>Settlement amounts (editable before print)</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 10 }}>
            {[
              ['diesel', 'Vehicle Diesel'],
              ['municipality', 'Municipality Charges'],
              ['checkPost', 'Check Post'],
              ['paid', 'Paid'],
              ['credit', 'Credit Bill Amount'],
              ['gpay', 'G-Pay Amount'],
              ['undelivered', 'UD (Undelivered)'],
              ['ondly', 'On Delivery'],
              ['others', 'Others']
            ].map(([key, label]) => (
              <div className="form-group" key={key} style={{ marginBottom: 0 }}>
                <label className="form-label">{label}</label>
                <input
                  type="number"
                  className="form-control"
                  value={settlement[key]}
                  onChange={(e) => setSettlement((prev) => ({ ...prev, [key]: e.target.value }))}
                />
              </div>
            ))}
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 18, marginBottom: 18 }}>
          <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
            <Fuel size={16} color="#d97706" />
            <h3 style={{ fontSize: '1.05rem' }}>Cash in hand — currency count</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 10 }}>
            {DENOMS.map((d) => (
              <div className="form-group" key={d.id} style={{ marginBottom: 0 }}>
                <label className="form-label">₹{d.label} ×</label>
                <input
                  type="number"
                  min="0"
                  className="form-control"
                  value={denoms[d.id]}
                  onChange={(e) => setDenoms((prev) => ({ ...prev, [d.id]: e.target.value }))}
                />
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, fontWeight: 800 }}>Grand Total: ₹{denomGrand.toLocaleString()}</div>
        </div>
      </div>

      <h3 className="no-print" style={{ fontSize: '1.05rem', marginBottom: 10, color: 'var(--primary-dark)' }}>
        Print preview — page 1 run sheet, page 2 settlement
      </h3>
      <div id="printableTripSheet" className="trip-sheet-doc">
        {/* PAGE 1 — Delivery Run Sheet */}
        <section className="trip-page trip-page-run">
          <div className="ts-header">
            <div className="ts-es-logo">
              <div className="ts-es-mark">ES</div>
              <div className="ts-es-word">TRANSPORTERS</div>
            </div>
            <div className="ts-brand">
              <div className="ts-brand-name">IGR QUICK PARCEL SERVICE</div>
              <div className="ts-brand-sub">ES TRANSPORTERS</div>
              <div className="ts-brand-place">KARAIKAL – PUDUCHERRY</div>
            </div>
            <div className="ts-igr-logo">
              <div className="ts-igr-ring">QUICK PARCEL SERVICE</div>
              <div className="ts-igr-center">IGR</div>
              <div className="ts-igr-co">RUDHAYA RANI &amp; CO</div>
            </div>
          </div>

          <div className="ts-meta-wrap">
            <table className="ts-meta">
              <tbody>
                <tr>
                  <td className="ts-meta-label">STAFF NAME</td>
                  <td className="ts-meta-val">{staffName}</td>
                  <td className="ts-meta-label">TO PAY</td>
                  <td className="ts-meta-val ts-right">{money(totals.toPay || totals.ondly)}</td>
                  <td className="ts-sheet-title" rowSpan={2}>
                    {sheetTitle}
                    <div className="ts-sheet-type">{typeLabel}</div>
                  </td>
                  <td className="ts-meta-label">DATE</td>
                  <td className="ts-meta-val">{formatDateIN(date)}</td>
                </tr>
                <tr>
                  <td className="ts-meta-label">DRIVER NAME</td>
                  <td className="ts-meta-val">{driverName}</td>
                  <td className="ts-meta-label">PAID</td>
                  <td className="ts-meta-val ts-right">{money(totals.paid)}</td>
                  <td className="ts-meta-label">T.NO</td>
                  <td className="ts-meta-val">{tripNo}</td>
                </tr>
                <tr>
                  <td className="ts-meta-label">VEHICLE</td>
                  <td className="ts-meta-val">{selectedDriver?.vehicle_no || sheet?.driver?.vehicle_no || ''}</td>
                  <td className="ts-meta-label">CREDIT</td>
                  <td className="ts-meta-val ts-right">{money(totals.credit)}</td>
                  <td className="ts-meta-label">OPENING KM</td>
                  <td className="ts-meta-val" colSpan={2}>{openingKm}</td>
                </tr>
                <tr>
                  <td className="ts-meta-label">TOTAL PCS</td>
                  <td className="ts-meta-val">{totals.totalPieces || ''}</td>
                  <td className="ts-meta-label">UD</td>
                  <td className="ts-meta-val ts-right">{money(totals.undelivered)}</td>
                  <td className="ts-meta-label">CLOSING KM</td>
                  <td className="ts-meta-val" colSpan={2}>{closingKm}</td>
                </tr>
                <tr>
                  <td className="ts-meta-label">ON DLY</td>
                  <td className="ts-meta-val ts-right">{money(totals.ondly)}</td>
                  <td className="ts-meta-label">GPAY</td>
                  <td className="ts-meta-val ts-right">{money(totals.gpay)}</td>
                  <td className="ts-meta-label">TOTAL KM</td>
                  <td className="ts-meta-val" colSpan={2}>{totalKm !== '' ? totalKm : ''}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <table className="ts-grid">
            <thead>
              <tr>
                <th style={{ width: '4%' }}>SL.NO</th>
                <th style={{ width: '6%' }}>DATE</th>
                <th style={{ width: '9%' }}>LR NO.</th>
                <th style={{ width: '4%' }}>PCS</th>
                <th style={{ width: '5%' }}>FROM</th>
                <th style={{ width: '5%' }}>TO</th>
                <th style={{ width: '9%' }}>SENDER</th>
                <th style={{ width: '9%' }}>RECEIVER</th>
                <th style={{ width: '7%' }}>FREIGHT CHARGES</th>
                <th style={{ width: '5%' }}>PAID</th>
                <th style={{ width: '5%' }}>CREDIT</th>
                <th style={{ width: '5%' }}>GPAY</th>
                <th style={{ width: '5%' }}>ON DLY</th>
                <th style={{ width: '5%' }}>UD</th>
                <th style={{ width: '4%' }}>SIGN</th>
                <th className="ts-remarks" style={{ width: '13%' }}>REMARKS</th>
                {sheetExists && (
                  <th className="no-print ts-action">ACTION</th>
                )}
              </tr>
            </thead>
            <tbody>
              {padRows(runOrders, RUN_SHEET_ROWS).map((o, idx) => (
                <tr key={`run-${idx}`}>
                  <td className="ts-center">{idx + 1}</td>
                  <td className="ts-center">{o ? formatDateIN(o.booking_date) : ''}</td>
                  <td>{o?.lr_number || ''}</td>
                  <td className="ts-center">{o?.pieces || ''}</td>
                  <td className="ts-center">{o ? shortStation(o.from_station) : ''}</td>
                  <td className="ts-center">{o ? shortStation(o.to_station) : ''}</td>
                  <td>{o?.sender_name || ''}</td>
                  <td>{o?.receiver_name || ''}</td>
                  <td className="ts-right">{o ? money(o.total_amount) : ''}</td>
                  <td className="ts-right">{paymentMark(o, 'paid')}</td>
                  <td className="ts-right">{paymentMark(o, 'credit')}</td>
                  <td className="ts-right">{paymentMark(o, 'gpay')}</td>
                  <td className="ts-right">{paymentMark(o, 'ondly')}</td>
                  <td className="ts-right">{paymentMark(o, 'ud')}</td>
                  <td></td>
                  <td className="ts-remarks">
                    {o?.source === 'carryover' ? 'Undelivered / next day' : (isUdOrder(o) ? 'UD' : '')}
                    {o?.remarks ? `${o.source === 'carryover' || isUdOrder(o) ? ' — ' : ''}${o.remarks}` : ''}
                  </td>
                  {sheetExists && (
                    <td className="no-print ts-action ts-center">
                      {o && (
                        <button
                          type="button"
                          className="btn btn-outline btn-xs"
                          onClick={() => setOrderToRemove(o)}
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              <tr className="ts-total-row">
                <td colSpan={3} className="ts-right"><strong>TOTAL</strong></td>
                <td className="ts-center"><strong>{totals.totalPieces || ''}</strong></td>
                <td colSpan={4}></td>
                <td className="ts-right"><strong>{money(totals.totalFreight)}</strong></td>
                <td className="ts-right"><strong>{money(totals.paid)}</strong></td>
                <td className="ts-right"><strong>{money(totals.credit)}</strong></td>
                <td className="ts-right"><strong>{money(totals.gpay)}</strong></td>
                <td className="ts-right"><strong>{money(totals.ondly)}</strong></td>
                <td className="ts-right"><strong>{money(totals.undelivered)}</strong></td>
                <td colSpan={2}></td>
                {sheetExists && <td className="no-print"></td>}
              </tr>
            </tbody>
          </table>

          <div className="ts-signs">
            <div>STAFF SIGNATURE :</div>
            <div>DRIVER SIGNATURE :</div>
            <div>CHECKED &amp; VERIFIED BY :</div>
          </div>
        </section>

        {/* PAGE 2 — Settlement Sheet */}
        <section className="trip-page trip-page-settle">
          <div className="ts-header">
            <div className="ts-es-logo">
              <div className="ts-es-mark">ES</div>
              <div className="ts-es-word">TRANSPORTERS</div>
            </div>
            <div className="ts-brand">
              <div className="ts-brand-name">IGR QUICK PARCEL SERVICE</div>
              <div className="ts-brand-sub">ES TRANSPORTERS</div>
              <div className="ts-brand-place">KARAIKAL – PUDUCHERRY</div>
              <div className="ts-settle-title">SETTLEMENT SHEET</div>
            </div>
            <div className="ts-igr-logo">
              <div className="ts-igr-ring">QUICK PARCEL SERVICE</div>
              <div className="ts-igr-center">IGR</div>
              <div className="ts-igr-co">RUDHAYA RANI &amp; CO</div>
            </div>
          </div>
          <div className="ts-date-line">DATE : {formatDateIN(date)} &nbsp;&nbsp; TYPE : {typeLabel}</div>

          <div className="ts-settle-grid">
            <div>
              <table className="ts-grid ts-small">
                <thead>
                  <tr>
                    <th style={{ width: '8%' }}>SL.NO</th>
                    <th>DESCRIPTION</th>
                    <th style={{ width: '18%' }}>AMOUNT</th>
                    <th style={{ width: '22%' }}>REMARKS</th>
                  </tr>
                </thead>
                <tbody>
                  {descRows.map((row, idx) => (
                    <tr key={`desc-${idx}`}>
                      <td className="ts-center">{idx + 1}</td>
                      <td>
                        <span className="no-print-input">
                          <input
                            className="ts-inline-input no-print"
                            value={row.description}
                            onChange={(e) => {
                              const next = [...descRows];
                              next[idx] = { ...next[idx], description: e.target.value };
                              setDescRows(next);
                            }}
                          />
                        </span>
                        <span className="print-only-text">{row.description}</span>
                      </td>
                      <td className="ts-right">{row.amount}</td>
                      <td>{row.remarks}</td>
                    </tr>
                  ))}
                  <tr className="ts-total-row">
                    <td colSpan={2} className="ts-right"><strong>TOTAL</strong></td>
                    <td className="ts-right"><strong>{money(descRows.reduce((s, r) => s + num(r.amount), 0))}</strong></td>
                    <td></td>
                  </tr>
                </tbody>
              </table>

              <div className="ts-block-title">OTHER BOOKING DETAILS</div>
              <table className="ts-grid ts-small">
                <thead>
                  <tr>
                    <th style={{ width: '8%' }}>SL.NO</th>
                    <th>LR NO. / FROM – TO / SENDER – RECEIVER</th>
                    <th style={{ width: '16%' }}>AMOUNT</th>
                    <th style={{ width: '18%' }}>REMARKS</th>
                  </tr>
                </thead>
                <tbody>
                  {otherBookingRows.map((o, idx) => (
                    <tr key={`ob-${idx}`}>
                      <td className="ts-center">{idx + 1}</td>
                      <td>
                        {o
                          ? `${o.lr_number} / ${shortStation(o.from_station)} – ${shortStation(o.to_station)} / ${o.sender_name} – ${o.receiver_name}`
                          : ''}
                      </td>
                      <td className="ts-right">{o ? money(o.total_amount) : ''}</td>
                      <td>{o ? ((o.source === 'carryover' ? 'Undelivered / next day' : (isUdOrder(o) ? 'UD' : '')) || o.remarks || '') : ''}</td>
                    </tr>
                  ))}
                  <tr className="ts-total-row">
                    <td colSpan={2} className="ts-right"><strong>TOTAL</strong></td>
                    <td className="ts-right"><strong>{money(overflowOrders.reduce((s, o) => s + num(o.total_amount), 0))}</strong></td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div>
              <table className="ts-grid ts-small">
                <thead>
                  <tr>
                    <th style={{ width: '10%' }}>SL.NO</th>
                    <th>DESCRIPTION</th>
                    <th style={{ width: '22%' }}>AMOUNT</th>
                    <th style={{ width: '22%' }}>REMARKS</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    [1, 'VEHICLE DIESEL', settlement.diesel],
                    [2, 'MUNICIPALITY CHARGES', settlement.municipality],
                    [3, 'CHECK POST', settlement.checkPost],
                    [4, 'PAID', settlement.paid],
                    [5, 'CREDIT BILL AMOUNT', settlement.credit],
                    [6, 'G-PAY AMOUNT', settlement.gpay],
                    [7, 'UD (UNDELIVERED)', settlement.undelivered],
                    [8, 'ON DELIVERY', settlement.ondly],
                    [9, 'OTHERS', settlement.others]
                  ].map(([n, label, amt]) => (
                    <tr key={n}>
                      <td className="ts-center">{n}</td>
                      <td>{label}</td>
                      <td className="ts-right">{money(amt)}</td>
                      <td></td>
                    </tr>
                  ))}
                  <tr className="ts-total-row">
                    <td></td>
                    <td className="ts-right"><strong>TOTAL</strong></td>
                    <td className="ts-right"><strong>{money(settlementTotal)}</strong></td>
                    <td></td>
                  </tr>
                </tbody>
              </table>

              <div className="ts-block-title">SUMMARY</div>
              <table className="ts-grid ts-small">
                <tbody>
                  <tr>
                    <td>COLLECTED AMOUNT</td>
                    <td className="ts-right">{money(collectedAmount)}</td>
                  </tr>
                  <tr>
                    <td>EXPENSES</td>
                    <td className="ts-right">{money(expenseAmount)}</td>
                  </tr>
                  <tr>
                    <td>BALANCE AMOUNT</td>
                    <td className="ts-right">{money(balanceAmount)}</td>
                  </tr>
                  <tr>
                    <td>CASH IN HAND</td>
                    <td className="ts-right">{money(denomGrand || balanceAmount)}</td>
                  </tr>
                </tbody>
              </table>

              <div className="ts-block-title">CURRENCY DENOMINATIONS</div>
              <table className="ts-grid ts-small">
                <thead>
                  <tr>
                    <th>SL.NO</th>
                    <th>CURRENCY DENOMINATIONS</th>
                    <th>NO'S</th>
                    <th>TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {denomLines.map((d, idx) => (
                    <tr key={d.id}>
                      <td className="ts-center">{idx + 1}</td>
                      <td>{d.label} ×</td>
                      <td className="ts-center">{d.count || ''}</td>
                      <td className="ts-right">{d.count ? money(d.total) : ''}</td>
                    </tr>
                  ))}
                  <tr className="ts-total-row">
                    <td colSpan={3} className="ts-right"><strong>GRAND TOTAL</strong></td>
                    <td className="ts-right"><strong>{money(denomGrand)}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="ts-signs">
            <div>STAFF SIGNATURE :</div>
            <div>DRIVER SIGNATURE :</div>
            <div>CHECKED &amp; VERIFIED BY :</div>
          </div>
        </section>
      </div>

      {orderToRemove && (
        <div className="modal-overlay no-print" onClick={() => !removing && setOrderToRemove(null)}>
          <div className="modal-box" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header" style={{ background: '#991b1b' }}>
              <div className="flex items-center gap-2">
                <AlertTriangle size={20} />
                <h3>Remove from trip sheet</h3>
              </div>
              <button type="button" className="modal-close" onClick={() => !removing && setOrderToRemove(null)}>
                <X size={22} />
              </button>
            </div>
            <div className="modal-body">
              <p style={{ fontSize: '0.95rem', color: 'var(--text-main)', marginBottom: 12 }}>
                Remove LR <strong>#{orderToRemove.lr_number || orderToRemove.id}</strong>
                {orderToRemove.sender_name ? <> from <strong>{orderToRemove.sender_name}</strong></> : null}
                {orderToRemove.receiver_name ? <> to <strong>{orderToRemove.receiver_name}</strong></> : null}
                {' '}from this trip sheet?
              </p>
              <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', marginBottom: 20 }}>
                The parcel will stay in orders. It will not print on this run sheet until you add it again.
              </p>
              <div className="flex justify-between items-center" style={{ gap: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setOrderToRemove(null)}
                  disabled={removing}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={handleRemoveOrder}
                  disabled={removing}
                >
                  {removing ? 'Removing...' : 'Yes, remove'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TripSheetsView;
