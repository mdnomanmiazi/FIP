export const STATUSES = ['Pending', 'Confirmed', 'Delivered', 'Completed'];
export const CATEGORIES = ['Injector', 'Kit', 'CR Items', 'China Items', 'Bosch Part Number', 'Nozzle', 'Plunger', 'Others'];

// Bangladesh mobile: 01XXXXXXXXX, optionally prefixed with +88 / 88
export const normPhone = (p) => {
  const d = String(p || '').replace(/[^\d+]/g, '').replace(/^\+?88(?=01)/, '');
  return d;
};
export const validPhone = (p) => /^01[3-9]\d{8}$/.test(normPhone(p));
export const telHref = (p) => `tel:+88${normPhone(p)}`;
export const waHref = (p) => `https://wa.me/88${normPhone(p)}`;

export const num = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Number(v));
export const money = (n) => '৳' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
export const toLocalInput = (d) => {
  const x = d ? new Date(d) : new Date();
  const off = x.getTimezoneOffset() * 60000;
  return new Date(x.getTime() - off).toISOString().slice(0, 16);
};
export const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const endOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
export const startOfWeek = (d = new Date()) => { const x = startOfDay(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return x; };
export const startOfMonth = (d = new Date()) => { const x = startOfDay(d); x.setDate(1); return x; };
export const dayKey = (d) => toLocalInput(d).slice(0, 10);

export function inRange(date, from, to) {
  const t = new Date(date).getTime();
  if (from && t < startOfDay(from).getTime()) return false;
  if (to && t > endOfDay(to).getTime()) return false;
  return true;
}
