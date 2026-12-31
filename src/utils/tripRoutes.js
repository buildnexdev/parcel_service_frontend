export const TRIP_ROUTES = [
  {
    id: 'pondy',
    label: 'Pondy Route',
    printTitle: 'PONDY ROUTE RUN SHEET',
    subtitle: 'Pondicherry, Cuddalore, Chidambaram, Parangipettai, Sirkali',
    color: '#1d4ed8',
    colorFrom: '#1d4ed8',
    colorTo: '#2563eb',
    stations: ['Pondicherry', 'Puducherry', 'Cuddalore', 'Chidambaram', 'Parangipettai', 'Sirkali']
  },
  {
    id: 'karaikal',
    label: 'Karaikal Route',
    printTitle: 'KARAIKAL ROUTE RUN SHEET',
    subtitle: 'Karaikal local & Nagore',
    color: '#0f766e',
    colorFrom: '#0f766e',
    colorTo: '#0d9488',
    stations: ['Karaikal', 'Nagore']
  },
  {
    id: 'nagai_thiruvarur',
    label: 'Nagai to Thiruvarur',
    printTitle: 'NAGAI – THIRUVARUR RUN SHEET',
    subtitle: 'Nagapattinam, Thiruvarur, Mayiladuthurai, Thiruthuraipoondi, Vedaranyam',
    color: '#b45309',
    colorFrom: '#b45309',
    colorTo: '#d97706',
    stations: ['Nagapattinam', 'Thiruvarur', 'Mayiladuthurai', 'Thiruthuraipoondi', 'Vedaranyam']
  }
];

const stationInList = (name, list) => {
  const n = String(name || '').toLowerCase().trim();
  if (!n) return false;
  if (list.some((s) => s.toLowerCase() === n)) return true;
  if (list.some((s) => s.toLowerCase() === 'pondicherry') && /pondi|pudu/.test(n)) return true;
  if (list.some((s) => s.toLowerCase() === 'nagapattinam') && /nagai|nagapattinam/.test(n)) return true;
  if (list.some((s) => s.toLowerCase() === 'karaikal') && /karaikal|kkl/.test(n)) return true;
  if (list.some((s) => s.toLowerCase() === 'thiruvarur') && /thiruvarur|tvr/.test(n)) return true;
  return list.some((s) => n.includes(s.toLowerCase()) || s.toLowerCase().includes(n));
};

export const getTripRoute = (id) => TRIP_ROUTES.find((r) => r.id === id) || TRIP_ROUTES[0];

export const tripRouteLabel = (id) => getTripRoute(id).label;

export const suggestTripRoute = (fromStation, toStation) => {
  const pondy = TRIP_ROUTES[0].stations;
  const nagai = TRIP_ROUTES[2].stations;
  if (stationInList(fromStation, pondy) || stationInList(toStation, pondy)) return 'pondy';
  if (stationInList(fromStation, nagai) || stationInList(toStation, nagai)) return 'nagai_thiruvarur';
  return 'karaikal';
};

export const orderMatchesRoute = (order, routeId) => {
  if (!order || !routeId) return false;
  return suggestTripRoute(order.from_station, order.to_station) === routeId;
};

export const shiftDate = (dateStr, days) => {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const isOpenDelivery = (status) => {
  const s = String(status || '').toUpperCase();
  return s !== 'DELIVERED' && s !== 'CANCELLED';
};

export const isUndelivered = (orderOrStatus) => {
  const s = String(
    typeof orderOrStatus === 'object' ? (orderOrStatus?.delivery_status || '') : (orderOrStatus || '')
  ).toUpperCase();
  return s === 'UNDELIVERED';
};
