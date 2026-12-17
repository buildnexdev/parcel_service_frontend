import { api } from '../api/api';
import {
  getLocalSheet,
  saveLocalSheet,
  assignLocalOrder,
  getLocalAssignmentMap,
  listLocalSheetsForDate,
  buildSuggestedOrders,
  localPrevSheet
} from './tripSheetStore';
import { tripRouteLabel } from './tripRoutes';

const safe = async (fn) => {
  try {
    return await fn();
  } catch {
    return null;
  }
};

const fetchOrderPool = async (date) => {
  const [report, undelivered, active] = await Promise.all([
    safe(() => api.getDailyReport({ date })),
    safe(() => api.getOrders({ delivery_status: 'UNDELIVERED', limit: 200 })),
    safe(() => api.getOrders({ exclude_delivered: 'true', limit: 200 }))
  ]);
  return {
    todayOrders: report?.orders || active?.orders || [],
    undeliveredOrders: undelivered?.orders || [],
    allOrders: [...(active?.orders || []), ...(report?.orders || []), ...(undelivered?.orders || [])]
  };
};

const refreshStatuses = (sheetOrders, pool) => {
  const byId = {};
  (pool || []).forEach((o) => { if (o?.id) byId[o.id] = o; });
  return (sheetOrders || []).map((o) => {
    const live = byId[o.id];
    return live ? { ...o, ...live, source: o.source } : o;
  });
};

export const loadTripSheet = async (date, route) => {
  const apiRes = await safe(() => api.getTripSheetByRoute({ date, route }));
  const pool = await fetchOrderPool(date);

  if (apiRes?.success && apiRes.exists && apiRes.sheet) {
    const sheet = {
      ...apiRes.sheet,
      orders: refreshStatuses(apiRes.sheet.orders, pool.allOrders)
    };
    saveLocalSheet(sheet);
    return {
      exists: true,
      sheet,
      suggested_orders: apiRes.suggested_orders || [],
      source: 'api'
    };
  }

  if (apiRes?.success && !apiRes.exists) {
    const prev = localPrevSheet(date, route);
    const suggested = (apiRes.suggested_orders && apiRes.suggested_orders.length)
      ? apiRes.suggested_orders
      : buildSuggestedOrders(pool.todayOrders, prev, pool.undeliveredOrders, route, date);
    return { exists: false, sheet: null, suggested_orders: suggested, source: 'api-empty' };
  }

  const local = getLocalSheet(date, route);
  const prev = localPrevSheet(date, route);
  if (local) {
    return {
      exists: true,
      sheet: { ...local, orders: refreshStatuses(local.orders, pool.allOrders) },
      suggested_orders: buildSuggestedOrders(pool.todayOrders, prev, pool.undeliveredOrders, route, date)
        .filter((o) => !(local.orders || []).some((x) => x.id === o.id)),
      source: 'local'
    };
  }

  return {
    exists: false,
    sheet: null,
    suggested_orders: buildSuggestedOrders(pool.todayOrders, prev, pool.undeliveredOrders, route, date),
    source: 'local-empty'
  };
};

export const createTripSheet = async (payload, suggestedOrders) => {
  const apiRes = await safe(() => api.createTripSheet({
    ...payload,
    order_ids: (suggestedOrders || []).map((o) => o.id)
  }));
  if (apiRes?.success && apiRes.sheet) {
    saveLocalSheet(apiRes.sheet);
    return apiRes.sheet;
  }

  const existing = getLocalSheet(payload.sheet_date, payload.route_type);
  const byId = {};
  (existing?.orders || []).forEach((o) => { if (o?.id) byId[o.id] = o; });
  (suggestedOrders || []).forEach((o) => { if (o?.id && !byId[o.id]) byId[o.id] = o; });
  const sheet = saveLocalSheet({
    ...(existing || {}),
    id: existing?.id || `local-${payload.sheet_date}-${payload.route_type}`,
    sheet_date: payload.sheet_date,
    route_type: payload.route_type,
    trip_no: payload.trip_no || existing?.trip_no || '',
    driver_id: payload.driver_id || existing?.driver_id || '',
    vehicle_no: payload.vehicle_no || existing?.vehicle_no || '',
    staff_name: payload.staff_name || existing?.staff_name || '',
    opening_km: payload.opening_km || existing?.opening_km || '',
    closing_km: payload.closing_km || existing?.closing_km || '',
    status: 'saved',
    orders: Object.values(byId),
    created_at: existing?.created_at || new Date().toISOString()
  });
  return sheet;
};

export const saveTripSheet = async (sheet, extras) => {
  const payload = {
    driver_id: extras.driver_id || sheet.driver_id || null,
    trip_no: extras.trip_no,
    staff_name: extras.staff_name,
    opening_km: extras.opening_km,
    closing_km: extras.closing_km,
    vehicle_no: extras.vehicle_no,
    settlement: extras.settlement,
    denoms: extras.denoms,
    desc_rows: extras.desc_rows,
    order_ids: (sheet.orders || []).map((o) => o.id)
  };

  if (sheet.id && !String(sheet.id).startsWith('local-')) {
    const apiRes = await safe(() => api.updateTripSheet(sheet.id, payload));
    if (apiRes?.success && apiRes.sheet) {
      saveLocalSheet(apiRes.sheet);
      return apiRes.sheet;
    }
  }

  const next = saveLocalSheet({
    ...sheet,
    ...payload,
    orders: sheet.orders || []
  });
  return next;
};

export const assignOrderToTripSheet = async (order, route, date) => {
  const sheetDate = date || (order.booking_date ? String(order.booking_date).slice(0, 10) : new Date().toISOString().split('T')[0]);
  const apiRes = await safe(() => api.assignOrderTripSheet({
    order_id: order.id,
    sheet_date: sheetDate,
    route_type: route || null
  }));
  const local = assignLocalOrder(order, sheetDate, route || null);
  if (apiRes?.success) {
    if (apiRes.sheet) saveLocalSheet(apiRes.sheet);
    return {
      trip_sheet_id: apiRes.trip_sheet_id || local.trip_sheet_id,
      route_type: apiRes.route_type || route,
      sheet_date: sheetDate,
      label: tripRouteLabel(apiRes.route_type || route)
    };
  }
  return local;
};

export const removeOrderFromTripSheet = async (sheet, orderId) => {
  if (sheet?.id && !String(sheet.id).startsWith('local-')) {
    await safe(() => api.removeTripSheetOrder(sheet.id, orderId));
  }
  const nextOrders = (sheet.orders || []).filter((o) => o.id !== orderId);
  return saveLocalSheet({ ...sheet, orders: nextOrders });
};

export const hydrateOrdersWithSheets = (orders) => {
  const map = getLocalAssignmentMap();
  return (orders || []).map((o) => {
    if (o.trip_route_type) {
      return { ...o, trip_route_type: o.trip_route_type, trip_sheet_label: tripRouteLabel(o.trip_route_type) };
    }
    const mapped = map[o.id];
    if (!mapped) return { ...o, trip_route_type: '', trip_sheet_label: '' };
    return {
      ...o,
      trip_sheet_id: o.trip_sheet_id || mapped.trip_sheet_id,
      trip_route_type: mapped.route_type,
      trip_sheet_date: mapped.sheet_date,
      trip_sheet_label: mapped.label
    };
  });
};

export const listSheetsForDate = async (date) => {
  const apiRes = await safe(() => api.getTripSheets({ date }));
  if (apiRes?.success && Array.isArray(apiRes.sheets) && apiRes.sheets.length) {
    return apiRes.sheets;
  }
  return listLocalSheetsForDate(date);
};
