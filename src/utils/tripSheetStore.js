import { TRIP_ROUTES, tripRouteLabel, shiftDate, isOpenDelivery, orderMatchesRoute } from './tripRoutes';

const KEY = 'es_trip_sheets_v1';

const loadAll = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
};

const persist = (all) => {
  localStorage.setItem(KEY, JSON.stringify(all));
};

export const localSheetKey = (date, route) => `${date}__${route}`;

export const getLocalSheet = (date, route) => loadAll()[localSheetKey(date, route)] || null;

export const listLocalSheetsForDate = (date) =>
  Object.values(loadAll()).filter((s) => s && s.sheet_date === date);

export const saveLocalSheet = (sheet) => {
  if (!sheet?.sheet_date || !sheet?.route_type) return sheet;
  const all = loadAll();
  const next = {
    ...sheet,
    id: sheet.id || `local-${sheet.sheet_date}-${sheet.route_type}`,
    updated_at: new Date().toISOString()
  };
  all[localSheetKey(sheet.sheet_date, sheet.route_type)] = next;
  persist(all);
  return next;
};

export const getLocalAssignmentMap = () => {
  const map = {};
  Object.values(loadAll()).forEach((sheet) => {
    (sheet.orders || []).forEach((o) => {
      if (!o?.id) return;
      const prev = map[o.id];
      if (!prev || String(sheet.sheet_date) >= String(prev.sheet_date)) {
        map[o.id] = {
          trip_sheet_id: sheet.id,
          route_type: sheet.route_type,
          sheet_date: sheet.sheet_date,
          label: tripRouteLabel(sheet.route_type)
        };
      }
    });
  });
  return map;
};

export const assignLocalOrder = (order, date, route, extra = {}) => {
  const all = loadAll();
  Object.keys(all).forEach((key) => {
    const sheet = all[key];
    if (sheet.sheet_date === date && Array.isArray(sheet.orders)) {
      sheet.orders = sheet.orders.filter((o) => o.id !== order.id);
    }
  });

  if (!route) {
    persist(all);
    return { trip_sheet_id: null };
  }

  const key = localSheetKey(date, route);
  let sheet = all[key];
  if (!sheet) {
    sheet = {
      id: `local-${date}-${route}`,
      sheet_date: date,
      route_type: route,
      status: 'saved',
      orders: [],
      created_at: new Date().toISOString(),
      ...extra
    };
  }
  const exists = (sheet.orders || []).some((o) => o.id === order.id);
  sheet.orders = exists
    ? sheet.orders.map((o) => (o.id === order.id ? { ...o, ...order, source: 'manual' } : o))
    : [...(sheet.orders || []), { ...order, source: 'manual' }];
  sheet.updated_at = new Date().toISOString();
  all[key] = sheet;
  persist(all);
  return {
    sheet,
    trip_sheet_id: sheet.id,
    route_type: route,
    sheet_date: date,
    label: tripRouteLabel(route)
  };
};

export const buildSuggestedOrders = (todayOrders, prevSheet, undeliveredOrders, route, date) => {
  const seen = new Set();
  const out = [];
  const push = (order, source) => {
    if (!order?.id || seen.has(order.id) || !orderMatchesRoute(order, route)) return;
    if (String(order.delivery_status).toUpperCase() === 'CANCELLED') return;
    seen.add(order.id);
    out.push({ ...order, source });
  };

  (prevSheet?.orders || []).filter((o) => isOpenDelivery(o.delivery_status)).forEach((o) => push(o, 'carryover'));
  (undeliveredOrders || []).forEach((o) => push(o, 'carryover'));
  (todayOrders || []).forEach((o) => {
    const bookedOnDate = !o.booking_date || String(o.booking_date).slice(0, 10) === date;
    if (bookedOnDate) push(o, 'booked');
  });
  return out;
};

export const localPrevSheet = (date, route) => getLocalSheet(shiftDate(date, -1), route);

export const routeOptions = TRIP_ROUTES;
