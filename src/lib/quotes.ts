import { r2, splitGST } from './utils';

export type QuoteLine = { material_name: string; hsn: string | null; unit: string; qty: number; rate: number };

/** GST on a quotation depends on the agency's state: same state as us → CGST + SGST, otherwise IGST. */
export function quoteTotals(q: { lines: QuoteLine[]; gst_rate: number; state_code?: string | null; agency_gstin?: string | null }, companyState: string) {
  const taxable = r2(q.lines.reduce((s, l) => s + l.qty * l.rate, 0));
  const st = q.state_code || (q.agency_gstin ? q.agency_gstin.slice(0, 2) : '');
  const intra = !st || st === companyState;
  const g = splitGST(taxable, q.gst_rate, intra);
  return { taxable, intra, cgst: g.cgst, sgst: g.sgst, igst: g.igst, gst: g.total, total: r2(taxable + g.total) };
}

/** Compare quotations of one work: material × agency matrix with lowest and average rate per material. */
export function compareQuotes<Q extends { id: number; lines: QuoteLine[] }>(quotes: Q[]) {
  const names = new Map<string, { name: string; unit: string }>();
  for (const q of quotes) for (const l of q.lines) { const k = l.material_name.trim().toLowerCase(); if (!names.has(k)) names.set(k, { name: l.material_name, unit: l.unit }); }
  return [...names].map(([k, m]) => {
    const rates = quotes.map((q) => q.lines.find((l) => l.material_name.trim().toLowerCase() === k)?.rate ?? null);
    const have = rates.filter((r): r is number => r != null && r > 0);
    return { ...m, rates, avg: have.length ? r2(have.reduce((a, b) => a + b, 0) / have.length) : 0, min: have.length ? Math.min(...have) : 0 };
  });
}
