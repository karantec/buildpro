import clsx, { type ClassValue } from 'clsx';

export const cn = (...v: ClassValue[]) => clsx(v);

/** Round to 2 decimals (rupees/paise). */
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const inrFmt = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 3 });

export const inr = (n: number | null | undefined) => '₹' + inrFmt.format(n ?? 0);
export const amt = (n: number | null | undefined) => inrFmt.format(n ?? 0);
export const qtyFmt = (n: number | null | undefined) => numFmt.format(n ?? 0);

/** Compact INR: ₹1.25 Cr / ₹4.50 L / ₹12,300 */
export function inrShort(n: number) {
  const a = Math.abs(n);
  const s = n < 0 ? '-' : '';
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)} L`;
  return `${s}₹${numFmt.format(a)}`;
}

const TZ = process.env.APP_TIMEZONE || 'Asia/Kolkata';

/** Today's date (YYYY-MM-DD) in the business timezone, not the server's. */
export function today(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function fmtDate(s?: string | null) {
  if (!s) return '—';
  const [y, m, d] = s.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return s;
  return `${String(d).padStart(2, '0')} ${MONTHS[m - 1]} ${y}`;
}

export function monthLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

export function monthRange(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}`, days: last };
}

/* ---------- Financial year (April–March) ---------- */
export function fyStartYear(date: string) {
  const [y, m] = date.split('-').map(Number);
  return m >= 4 ? y : y - 1;
}
export const fyLabel = (startYear: number) => `${startYear}-${String((startYear + 1) % 100).padStart(2, '0')}`;
export const fyRange = (startYear: number) => ({ from: `${startYear}-04-01`, to: `${startYear + 1}-03-31` });
export const currentFY = () => fyStartYear(today());
export function fyOptions(count = 6) {
  const cur = currentFY();
  return Array.from({ length: count }, (_, i) => cur - i).map((y) => ({ value: String(y), label: `FY ${fyLabel(y)}` }));
}

/** Resolve report period from search params: ?fy=2026 or ?from=&to= . */
export function resolvePeriod(sp: { fy?: string; from?: string; to?: string }) {
  if (sp.from && sp.to) return { from: sp.from, to: sp.to, fy: '' };
  const fy = Number(sp.fy) || currentFY();
  return { ...fyRange(fy), fy: String(fy) };
}

/* ---------- India: states, GSTIN, PAN ---------- */
export const STATES: { code: string; name: string }[] = [
  ['01', 'Jammu & Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'],
  ['05', 'Uttarakhand'], ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'],
  ['10', 'Bihar'], ['11', 'Sikkim'], ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'],
  ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'], ['18', 'Assam'], ['19', 'West Bengal'],
  ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'], ['24', 'Gujarat'],
  ['26', 'Dadra & Nagar Haveli and Daman & Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
  ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'],
  ['35', 'Andaman & Nicobar Islands'], ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'],
].map(([code, name]) => ({ code, name }));

export const stateName = (code?: string | null) => STATES.find((s) => s.code === code)?.name ?? '';
export const stateLabel = (code?: string | null) => (code ? `${code} – ${stateName(code)}` : '—');
export const stateOptions = STATES.map((s) => ({ value: s.code, label: `${s.code} – ${s.name}` }));

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_RE = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const isValidGSTIN = (v: string) => GSTIN_RE.test(v.toUpperCase());
export const isValidPAN = (v: string) => PAN_RE.test(v.toUpperCase());

/** Normalises and validates optional GSTIN/PAN. Returns an error string or null. */
export function checkTaxIds(gstin: string, pan: string): string | null {
  if (gstin && !isValidGSTIN(gstin)) return 'GSTIN is not valid (expected 15 characters, e.g. 20ABCDE1234F1Z5).';
  if (pan && !isValidPAN(pan)) return 'PAN is not valid (expected format ABCDE1234F).';
  return null;
}

/* ---------- GST maths ---------- */
export function splitGST(taxable: number, ratePct: number, intraState: boolean) {
  const tax = r2((taxable * ratePct) / 100);
  if (intraState) {
    const half = r2(tax / 2);
    return { cgst: half, sgst: r2(tax - half), igst: 0, total: tax };
  }
  return { cgst: 0, sgst: 0, igst: tax, total: tax };
}

/* ---------- Amount in words (Indian numbering) ---------- */
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function below100(n: number) {
  return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return (h ? ONES[h] + ' Hundred' + (r ? ' ' : '') : '') + (r ? below100(r) : '');
}

export function amountInWords(value: number): string {
  const v = Math.abs(r2(value));
  let rupees = Math.floor(v);
  const paise = Math.round((v - rupees) * 100);
  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';
  const parts: string[] = [];
  const crore = Math.floor(rupees / 1e7); rupees %= 1e7;
  const lakh = Math.floor(rupees / 1e5); rupees %= 1e5;
  const thousand = Math.floor(rupees / 1e3); rupees %= 1e3;
  if (crore) parts.push(below1000(crore) + ' Crore');
  if (lakh) parts.push(below100(lakh) + ' Lakh');
  if (thousand) parts.push(below100(thousand) + ' Thousand');
  if (rupees) parts.push(below1000(rupees));
  let out = parts.length ? 'Rupees ' + parts.join(' ') : 'Rupees Zero';
  if (paise) out += ' and ' + below100(paise) + ' Paise';
  return out + ' Only';
}

/* ---------- CSV ---------- */
export function toCSV(rows: Record<string, unknown>[], columns?: string[]) {
  const cols = columns ?? (rows[0] ? Object.keys(rows[0]) : []);
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    let s = String(v);
    // Neutralise spreadsheet formula injection
    if (/^[=+\-@]/.test(s) && Number.isNaN(Number(s))) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n');
}

export const PAYMENT_MODES = ['Bank', 'Cash', 'UPI', 'Cheque', 'NEFT/RTGS'];
export const UNITS = ['Nos', 'Bag', 'Kg', 'MT', 'Cft', 'Cum', 'Sqm', 'Sqft', 'Rmt', 'Ltr', 'Brass', 'Day', 'LS'];
export const GST_SLABS = [0, 5, 12, 18, 28];

/* ---------- Equipment (JCB etc.) hire billing ---------- */
/** Current date-time in the business timezone as YYYY-MM-DDTHH:MM. */
export function nowLocal(): string {
  return new Date().toLocaleString('sv-SE', { timeZone: TZ }).slice(0, 16).replace(' ', 'T');
}

export const EQUIPMENT_TYPES = ['JCB', 'Excavator', 'Poclain', 'Crane', 'Road Roller', 'Tipper / Dumper', 'Tractor Trolley', 'Concrete Mixer', 'Transit Mixer', 'Compressor', 'Generator', 'Other'];

/** Billable quantity and amount for a hire. HOUR: wall-clock hours less idle hours. DAY: calendar days, start and end day both counted. */
export function calcEquipment(startAt: string, endAt: string | null | undefined, basis: 'HOUR' | 'DAY', rate: number, idleHours = 0, gstRate = 0) {
  if (!startAt || !endAt) return { hours: 0, qty: 0, amount: 0, gst: 0, total: 0 };
  const ms = Date.parse(endAt + ':00Z') - Date.parse(startAt + ':00Z');
  if (!(ms > 0)) return { hours: 0, qty: 0, amount: 0, gst: 0, total: 0 };
  const hours = Math.max(0, r2(ms / 3600000 - idleHours));
  const qty = basis === 'HOUR' ? hours : daysBetween(startAt.slice(0, 10), endAt.slice(0, 10)) + 1;
  const amount = r2(qty * rate);
  const gst = r2((amount * gstRate) / 100);
  return { hours, qty, amount, gst, total: r2(amount + gst) };
}

export const fmtDateTime = (s?: string | null) => (s ? `${fmtDate(s)} ${s.slice(11, 16)}` : '—');
export const fmtHours = (h: number) => `${Math.floor(h)}h ${String(Math.round((h % 1) * 60)).padStart(2, '0')}m`;

/** Rank tender bidders by quoted amount: lowest = L1, next = L2 … (ties keep the earlier entry first). */
export function rankBidders<T extends { id: number; quoted_amount: number }>(bidders: T[]) {
  return [...bidders].sort((a, b) => a.quoted_amount - b.quoted_amount || a.id - b.id).map((b, i) => ({ ...b, rank: i + 1 }));
}
