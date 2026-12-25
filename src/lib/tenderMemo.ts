// Shared by the form (live preview), the server action (what gets saved) and the detail page.
// Not a 'use server' file, so it can export constants and plain functions.
export const RATE_TYPES = ['Above', 'Below', 'At Par'] as const;
export const PAYMENT_DURATIONS = ['6 months', '1 year', '2 years', '3 years', '5 years', '7 years'] as const;
export const QUALIFICATIONS = [
  { value: 'Pending', label: 'Pending' },
  { value: 'LOE', label: 'LOE (Letter of Extension)' },
  { value: 'Disqualified', label: 'Disqualified' },
] as const;
export const MEMO_DEFAULTS = { sd_pct: 8, it_pct: 1, cgst_pct: 1, sgst_pct: 1, cess_pct: 1, s_fee: 0, royalty: 0 };
export type Memo = typeof MEMO_DEFAULTS;

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Estimated cost adjusted by the Above / Below / At Par percentage. */
export function tenderValue(estimated: number, type: string, pct: number) {
  const p = type === 'At Par' ? 0 : Math.max(0, pct || 0);
  const f = type === 'Above' ? 1 + p / 100 : type === 'Below' ? 1 - p / 100 : 1;
  return r2(Math.max(0, estimated || 0) * f);
}

/** Memo of Payment: percentage deductions on the MB Book Amount, then S.FEE and Royalty; the balance is paid By Cheque. */
export function memoOfPayment(base: number, m: Partial<Memo> = {}) {
  const v = { ...MEMO_DEFAULTS, ...m };
  const b = Math.max(0, base || 0);
  const rows = ([['S.D.', 'sd_pct'], ['I.T.', 'it_pct'], ['CGST', 'cgst_pct'], ['SGST', 'sgst_pct'], ['CESS', 'cess_pct']] as const).map(([label, key]) => ({
    label, key, pct: v[key], amount: r2((b * v[key]) / 100),
  }));
  const deductions = r2(rows.reduce((s, r) => s + r.amount, 0) + v.s_fee + v.royalty);
  return { rows, s_fee: v.s_fee, royalty: v.royalty, deductions, byCheque: r2(b - deductions) };
}