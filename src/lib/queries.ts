import { byId, find, findOne, getCompanyDoc, type Doc } from './db';
import { addDays, daysBetween, r2, today } from './utils';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Company = {
  id: number; name: string; gstin: string | null; pan: string | null; address: string | null;
  state_code: string; phone: string | null; email: string | null;
  bank_name: string | null; bank_account: string | null; bank_ifsc: string | null;
  invoice_prefix: string; terms: string | null;
};
export const getCompany = () => getCompanyDoc() as Promise<Company>;

const sum = (rows: any[], f: (r: any) => number) => rows.reduce((s, r) => s + (f(r) || 0), 0);
const between = (field: string, from?: string, to?: string) => ({ [field]: { $gte: from ?? '0000-01-01', $lte: to ?? '9999-12-31' } });

/* ---------- option lists ---------- */
export async function projectOptions(activeOnly = false) {
  const rows = await find<any>('projects', activeOnly ? { status: { $in: ['Active', 'Planning'] } } : {});
  return rows
    .map((p) => ({ id: p.id as number, code: p.code as string, name: p.name as string, status: p.status as string }))
    .sort((a, b) => Number(a.status === 'Completed') - Number(b.status === 'Completed') || a.code.localeCompare(b.code));
}
export const clientOptions = async () =>
  (await find<any>('clients')).map((c) => ({ id: c.id as number, name: c.name as string })).sort((a, b) => a.name.localeCompare(b.name));
export const vendorOptions = async () =>
  (await find<any>('vendors'))
    .map((v) => ({ id: v.id as number, name: v.name as string, category: v.category as string, tds_pct: (v.tds_pct ?? 0) as number, state_code: (v.state_code ?? null) as string | null, gstin: (v.gstin ?? null) as string | null, address: (v.address ?? null) as string | null }))
    .sort((a, b) => a.name.localeCompare(b.name));
export type Material = { id: number; name: string; unit: string; hsn: string | null; gst_rate: number; category: string; min_stock: number; rate: number };
export const materialList = async (): Promise<Material[]> =>
  (await find<Material>('materials')).map((m) => ({ ...m, rate: m.rate ?? 0 })).sort((a, b) => a.name.localeCompare(b.name));

/* ---------- stock (moving-average valuation by replaying the ledger) ---------- */
export type StockRow = { material_id: number; project_id: number | null; qty: number; value: number; avg: number };

export async function stockBalances(materialId?: number): Promise<StockRow[]> {
  const rows = await find<any>('stock_moves', materialId ? { material_id: materialId } : {});
  rows.sort((a, b) => (a.move_date < b.move_date ? -1 : a.move_date > b.move_date ? 1 : a.id - b.id));
  const map = new Map<string, { material_id: number; project_id: number | null; qty: number; value: number }>();
  for (const r of rows) {
    const key = `${r.material_id}:${r.project_id ?? 'S'}`;
    let s = map.get(key);
    if (!s) map.set(key, (s = { material_id: r.material_id, project_id: r.project_id ?? null, qty: 0, value: 0 }));
    if (r.qty >= 0) {
      s.qty += r.qty;
      s.value += r.qty * r.rate;
    } else {
      const out = -r.qty;
      const avg = s.qty > 0 ? s.value / s.qty : r.rate;
      s.value -= out * avg;
      s.qty -= out;
    }
  }
  return [...map.values()].map((s) => {
    const qty = Math.abs(s.qty) < 1e-9 ? 0 : s.qty;
    const value = qty === 0 ? 0 : s.value;
    return { ...s, qty, value, avg: qty > 0 ? value / qty : 0 };
  });
}

export async function stockAt(materialId: number, projectId: number | null): Promise<StockRow> {
  return (await stockBalances(materialId)).find((s) => s.project_id === projectId) ?? { material_id: materialId, project_id: projectId, qty: 0, value: 0, avg: 0 };
}

export async function lowStock() {
  const mats = (await materialList()).filter((m) => m.min_stock > 0);
  const bal = await stockBalances();
  return mats
    .map((m) => ({ ...m, qty: bal.find((b) => b.material_id === m.id && b.project_id === null)?.qty ?? 0 }))
    .filter((m) => m.qty < m.min_stock);
}

/* ---------- site-wise financials ---------- */
export type SiteFinancials = {
  id: number; code: string; name: string; status: string; client_name: string | null;
  contract_value: number; other_budget: number;
  boq_material: number; boq_labour: number; boq_client_value: number;
  income: number; received: number;
  material_cost: number; labour_cost: number; subcontract_cost: number; equipment_cost: number; other_cost: number;
  budget: number; actual: number; profit: number; margin: number; variance: number;
};

export async function siteFinancials(opts: { from?: string; to?: string; projectId?: number } = {}): Promise<SiteFinancials[]> {
  const pf = opts.projectId ? { project_id: opts.projectId } : {};
  const [projects, clients, boq, invoices, receipts, moves, att, bills, expenses, equipment] = await Promise.all([
    find<any>('projects', opts.projectId ? { id: opts.projectId } : {}),
    find<any>('clients'),
    find<any>('boq_items', pf),
    find<any>('invoices', { ...pf, ...between('inv_date', opts.from, opts.to) }),
    find<any>('client_receipts', { ...pf, ...between('rcpt_date', opts.from, opts.to) }),
    find<any>('stock_moves', { ...pf, project_id: opts.projectId ?? { $ne: null }, type: { $in: ['RECEIPT', 'ISSUE_IN', 'RETURN_OUT'] }, ...between('move_date', opts.from, opts.to) }),
    find<any>('attendance', { ...pf, ...between('att_date', opts.from, opts.to) }),
    find<any>('vendor_bills', between('bill_date', opts.from, opts.to)),
    find<any>('expenses', { ...pf, ...between('exp_date', opts.from, opts.to) }),
    find<any>('equipment_logs', { ...pf, end_at: { $ne: null }, ...between('start_at', opts.from, (opts.to ?? '9999-12-31') + 'T99') }),
  ]);
  const clientName = new Map(clients.map((c) => [c.id, c.name]));
  const out = projects.map((p) => {
    const mine = <T extends Doc>(rows: T[]) => rows.filter((r) => r.project_id === p.id);
    const b = mine(boq);
    const lines = bills.flatMap((bl) => (bl.lines ?? []).filter((l: any) => l.project_id === p.id && !l.material_id));
    const boq_material = sum(b, (i) => i.quantity * i.unit_rate);
    const boq_labour = sum(b, (i) => i.quantity * i.labour_rate);
    const s = {
      id: p.id, code: p.code, name: p.name, status: p.status, client_name: clientName.get(p.client_id) ?? null,
      contract_value: p.contract_value ?? 0, other_budget: p.other_budget ?? 0, boq_material, boq_labour,
      boq_client_value: sum(b, (i) => i.quantity * (i.client_rate > 0 ? i.client_rate : i.unit_rate + i.labour_rate)),
      income: sum(mine(invoices), (i) => i.gross_amount),
      received: sum(mine(receipts), (r) => r.amount),
      material_cost: sum(mine(moves), (m) => m.qty * m.rate),
      labour_cost: sum(mine(att), (a) => a.wage),
      subcontract_cost: sum(lines.filter((l: any) => l.cost_head === 'Subcontract'), (l) => l.taxable),
      equipment_cost: sum(mine(equipment), (e) => e.amount + (e.itc_eligible ? 0 : e.gst_amount)),
      other_cost:
        sum(lines.filter((l: any) => l.cost_head !== 'Subcontract'), (l) => l.taxable) +
        sum(mine(expenses), (e) => e.amount + (e.itc_eligible ? 0 : (e.cgst ?? 0) + (e.sgst ?? 0) + (e.igst ?? 0))),
    };
    const budget = boq_material + boq_labour + s.other_budget;
    const actual = s.material_cost + s.labour_cost + s.subcontract_cost + s.equipment_cost + s.other_cost;
    const profit = s.income - actual;
    return { ...s, budget, actual, profit, margin: s.income > 0 ? (profit / s.income) * 100 : 0, variance: budget - actual } as SiteFinancials;
  });
  return out.sort((a, b) => Number(a.status === 'Completed') - Number(b.status === 'Completed') || a.code.localeCompare(b.code));
}

export const sumFin = (rows: SiteFinancials[]) =>
  rows.reduce(
    (a, r) => ({ income: a.income + r.income, received: a.received + r.received, actual: a.actual + r.actual, profit: a.profit + r.profit, budget: a.budget + r.budget }),
    { income: 0, received: 0, actual: 0, profit: 0, budget: 0 },
  );

/* ---------- client side ledger ---------- */
export async function clientLedger(projectId: number) {
  const [invs, rcs] = await Promise.all([find<any>('invoices', { project_id: projectId }), find<any>('client_receipts', { project_id: projectId })]);
  const inv = {
    n: invs.length, gross: sum(invs, (i) => i.gross_amount), gst: sum(invs, (i) => i.gst_total), total: sum(invs, (i) => i.invoice_total),
    retention: sum(invs, (i) => i.retention_amount), adv_rec: sum(invs, (i) => i.advance_recovery), tds: sum(invs, (i) => i.tds_amount),
    other: sum(invs, (i) => i.other_deduction), net: sum(invs, (i) => i.net_payable),
  };
  const kind = (k: string) => sum(rcs.filter((r) => r.kind === k), (r) => r.amount);
  const rc = { received: kind('RECEIPT'), advance: kind('ADVANCE'), retention_released: kind('RETENTION') };
  return { ...inv, ...rc, outstanding: r2(inv.net - rc.received), advance_balance: r2(rc.advance - inv.adv_rec), retention_held: r2(inv.retention - rc.retention_released) };
}

export function invoiceStatus(net: number, paid: number, due: string | null) {
  if (paid >= net - 0.5) return 'Paid';
  if (due && due < today()) return 'Overdue';
  return paid > 0 ? 'Partial' : 'Unpaid';
}

export async function listInvoices(f: { projectId?: number; from?: string; to?: string } = {}) {
  const [invs, projects, clients, receipts] = await Promise.all([
    find<any>('invoices', { ...(f.projectId ? { project_id: f.projectId } : {}), ...between('inv_date', f.from, f.to) }),
    find<any>('projects'), find<any>('clients'), find<any>('client_receipts', { kind: 'RECEIPT', invoice_id: { $ne: null } }),
  ]);
  const pm = new Map(projects.map((p) => [p.id, p]));
  const cm = new Map(clients.map((c) => [c.id, c]));
  const paidBy = new Map<number, number>();
  for (const r of receipts) paidBy.set(r.invoice_id, (paidBy.get(r.invoice_id) ?? 0) + r.amount);
  return invs
    .sort((a, b) => (a.inv_date < b.inv_date ? 1 : a.inv_date > b.inv_date ? -1 : b.id - a.id))
    .map((i) => {
      const paid = paidBy.get(i.id) ?? 0;
      return {
        ...i, project_name: pm.get(i.project_id)?.name as string, project_code: pm.get(i.project_id)?.code as string, client_name: cm.get(i.client_id)?.name as string,
        paid, balance: r2(i.net_payable - paid), status: invoiceStatus(i.net_payable, paid, i.due_date ?? null),
      };
    });
}

/** Quantities already billed per BOQ item for a project. */
export async function billedQtyByBoq(projectId: number): Promise<Map<number, number>> {
  const invs = await find<any>('invoices', { project_id: projectId });
  const m = new Map<number, number>();
  for (const i of invs) for (const l of i.lines ?? []) if (l.boq_item_id) m.set(l.boq_item_id, (m.get(l.boq_item_id) ?? 0) + l.this_qty);
  return m;
}

/* ---------- vendor side ---------- */
export async function listBills(f: { vendorId?: number; projectId?: number; from?: string; to?: string } = {}) {
  const [bills, vendors, pays] = await Promise.all([
    find<any>('vendor_bills', { ...(f.vendorId ? { vendor_id: f.vendorId } : {}), ...between('bill_date', f.from, f.to) }),
    find<any>('vendors'), find<any>('vendor_payments', { bill_id: { $ne: null } }),
  ]);
  const vm = new Map(vendors.map((v) => [v.id, v.name]));
  const paidBy = new Map<number, number>();
  for (const p of pays) paidBy.set(p.bill_id, (paidBy.get(p.bill_id) ?? 0) + p.amount);
  return bills
    .filter((b) => !f.projectId || (b.lines ?? []).some((l: any) => l.project_id === f.projectId))
    .sort((a, b) => (a.bill_date < b.bill_date ? 1 : a.bill_date > b.bill_date ? -1 : b.id - a.id))
    .map((b) => {
      const paid = paidBy.get(b.id) ?? 0;
      return {
        ...b, vendor_name: vm.get(b.vendor_id) as string, paid, balance: r2(b.net_payable - paid),
        status: paid >= b.net_payable - 0.5 ? 'Paid' : b.due_date && b.due_date < today() ? 'Overdue' : paid > 0 ? 'Partial' : 'Unpaid',
      };
    });
}

export async function vendorBalances() {
  const [vendors, bills, pays] = await Promise.all([find<any>('vendors'), find<any>('vendor_bills'), find<any>('vendor_payments')]);
  return vendors
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((v) => {
      const billed = sum(bills.filter((b) => b.vendor_id === v.id), (b) => b.net_payable);
      const paid = sum(pays.filter((p) => p.vendor_id === v.id), (p) => p.amount);
      return { id: v.id as number, name: v.name as string, category: v.category as string, gstin: v.gstin as string | null, billed, paid, outstanding: r2(billed - paid) };
    });
}

export type AgeBuckets = { current: number; d30: number; d60: number; d90: number; d90p: number; total: number };
export function ageing(items: { due: string | null; ref: string; amount: number }[]): AgeBuckets {
  const t = today();
  const b: AgeBuckets = { current: 0, d30: 0, d60: 0, d90: 0, d90p: 0, total: 0 };
  for (const it of items) {
    if (it.amount <= 0.5) continue;
    const over = daysBetween(it.due || it.ref, t);
    if (over <= 0) b.current += it.amount;
    else if (over <= 30) b.d30 += it.amount;
    else if (over <= 60) b.d60 += it.amount;
    else if (over <= 90) b.d90 += it.amount;
    else b.d90p += it.amount;
    b.total += it.amount;
  }
  return b;
}

/* ---------- labour ---------- */
export async function workerBalances(upto: string) {
  const [workers, att, pays, advs] = await Promise.all([
    find<any>('workers'), find<any>('attendance', { att_date: { $lte: upto } }), find<any>('wage_payments'), find<any>('labour_advances'),
  ]);
  return workers
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name))
    .map((w) => {
      const accrued = sum(att.filter((a) => a.worker_id === w.id), (a) => a.wage);
      const settled = sum(pays.filter((p) => p.worker_id === w.id), (p) => p.gross);
      const advances = sum(advs.filter((a) => a.worker_id === w.id), (a) => a.amount);
      const recovered = sum(pays.filter((p) => p.worker_id === w.id), (p) => p.advance_recovered);
      return { ...w, half_day_wage: w.half_day_wage || w.daily_wage / 2, accrued, settled, advances, recovered, due: r2(Math.max(0, accrued - settled)), advance_balance: r2(advances - recovered) };
    });
}

/* ---------- GST ---------- */
export async function gstMonthly(from: string, to: string) {
  const [invs, bills, exps, equip] = await Promise.all([
    find<any>('invoices', between('inv_date', from, to)),
    find<any>('vendor_bills', { itc_eligible: 1, ...between('bill_date', from, to) }),
    find<any>('expenses', { itc_eligible: 1, ...between('exp_date', from, to) }),
    find<any>('equipment_logs', { itc_eligible: 1, end_at: { $ne: null }, ...between('start_at', from, to + 'T99') }),
  ]);
  const acc = new Map<string, any>();
  const row = (m: string) => {
    if (!acc.has(m)) acc.set(m, { month: m, out_taxable: 0, out_cgst: 0, out_sgst: 0, out_igst: 0, in_taxable: 0, in_cgst: 0, in_sgst: 0, in_igst: 0 });
    return acc.get(m);
  };
  for (const i of invs) { const r = row(i.inv_date.slice(0, 7)); r.out_taxable += i.gross_amount; r.out_cgst += i.cgst; r.out_sgst += i.sgst; r.out_igst += i.igst; }
  for (const b of bills) { const r = row(b.bill_date.slice(0, 7)); r.in_taxable += b.taxable; r.in_cgst += b.cgst; r.in_sgst += b.sgst; r.in_igst += b.igst; }
  for (const e of exps) { const r = row(e.exp_date.slice(0, 7)); r.in_taxable += e.amount; r.in_cgst += e.cgst ?? 0; r.in_sgst += e.sgst ?? 0; r.in_igst += e.igst ?? 0; }
  for (const e of equip) { const r = row(e.start_at.slice(0, 7)); r.in_taxable += e.amount; r.in_cgst += e.gst_amount / 2; r.in_sgst += e.gst_amount / 2; }
  return [...acc.values()].sort((a, b) => a.month.localeCompare(b.month)).map((r) => {
    const out_tax = r.out_cgst + r.out_sgst + r.out_igst;
    const in_tax = r.in_cgst + r.in_sgst + r.in_igst;
    return { ...r, out_tax, in_tax, net: r2(out_tax - in_tax) };
  });
}

export async function salesRegister(from: string, to: string) {
  const [invs, clients, projects] = await Promise.all([find<any>('invoices', between('inv_date', from, to)), find<any>('clients'), find<any>('projects')]);
  const cm = new Map(clients.map((c) => [c.id, c]));
  const pm = new Map(projects.map((p) => [p.id, p]));
  return invs.sort((a, b) => (a.inv_date < b.inv_date ? -1 : a.inv_date > b.inv_date ? 1 : a.id - b.id)).map((i) => ({
    inv_no: i.inv_no, inv_date: i.inv_date, client: cm.get(i.client_id)?.name, client_gstin: cm.get(i.client_id)?.gstin ?? null,
    place_of_supply: pm.get(i.project_id)?.state_code ?? null, project: pm.get(i.project_id)?.name, taxable: i.gross_amount, gst_rate: i.gst_rate,
    cgst: i.cgst, sgst: i.sgst, igst: i.igst, invoice_total: i.invoice_total, tds_amount: i.tds_amount,
  }));
}

export async function purchaseRegister(from: string, to: string) {
  const [bills, vendors] = await Promise.all([find<any>('vendor_bills', between('bill_date', from, to)), find<any>('vendors')]);
  const vm = new Map(vendors.map((v) => [v.id, v]));
  return bills.sort((a, b) => (a.bill_date < b.bill_date ? -1 : a.bill_date > b.bill_date ? 1 : a.id - b.id)).map((b) => ({
    bill_no: b.bill_no, bill_date: b.bill_date, vendor: vm.get(b.vendor_id)?.name, vendor_gstin: vm.get(b.vendor_id)?.gstin ?? null, state_code: vm.get(b.vendor_id)?.state_code ?? null,
    taxable: b.taxable, cgst: b.cgst, sgst: b.sgst, igst: b.igst, total: b.total, tds_amount: b.tds_amount, itc: b.itc_eligible ? 'Yes' : 'No',
  }));
}

/* ---------- dashboard ---------- */
export async function monthlySeries(from: string, to: string) {
  const [inv, rec, bills, att, exp, eq] = await Promise.all([
    find<any>('invoices', between('inv_date', from, to)), find<any>('client_receipts', between('rcpt_date', from, to)),
    find<any>('vendor_bills', between('bill_date', from, to)), find<any>('attendance', between('att_date', from, to)),
    find<any>('expenses', between('exp_date', from, to)), find<any>('equipment_logs', { end_at: { $ne: null }, ...between('start_at', from, to + 'T99') }),
  ]);
  const months: string[] = [];
  let [y, m] = from.split('-').map(Number);
  const [ty, tm] = to.split('-').map(Number);
  while (y < ty || (y === ty && m <= tm)) { months.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
  const tot = (rows: any[], dateKey: string, k: string, f: (r: any) => number) => sum(rows.filter((r) => r[dateKey].slice(0, 7) === k), f);
  return months.map((k) => ({
    month: k, billed: tot(inv, 'inv_date', k, (r) => r.gross_amount), received: tot(rec, 'rcpt_date', k, (r) => r.amount),
    spend: tot(bills, 'bill_date', k, (r) => r.taxable) + tot(att, 'att_date', k, (r) => r.wage) + tot(exp, 'exp_date', k, (r) => r.amount) + tot(eq, 'start_at', k, (r) => r.amount),
  }));
}

export async function dashboardData(from: string, to: string) {
  const [sites, invoices, bills, pays, low, series, activeProjects] = await Promise.all([
    siteFinancials({ from, to }), listInvoices(), listBills(), find<any>('vendor_payments', { bill_id: null }), lowStock(), monthlySeries(from, to),
    find<any>('projects', { status: 'Active' }),
  ]);
  const t = sumFin(sites);
  const receivables = ageing(invoices.map((x) => ({ due: x.due_date ?? null, ref: x.inv_date, amount: x.balance })));
  const payables = ageing(bills.map((b) => ({ due: b.due_date ?? null, ref: b.bill_date, amount: b.balance })));
  return {
    sites, totals: t, receivables, payables: { ...payables, total: Math.max(0, payables.total - sum(pays, (p) => p.amount)) },
    activeProjects: activeProjects.length,
    overdueInvoices: invoices.filter((i) => i.status === 'Overdue').slice(0, 5),
    overdueBills: bills.filter((b) => b.status === 'Overdue').slice(0, 5),
    low, series,
  };
}

export async function nextRaNo(projectId: number) {
  const invs = await find<any>('invoices', { project_id: projectId });
  return Math.max(0, ...invs.map((i) => i.ra_no ?? 0)) + 1;
}

export { addDays, byId, findOne };
