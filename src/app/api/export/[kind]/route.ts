import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth';
import { find } from '@/lib/db';
import { listBills, listInvoices, purchaseRegister, salesRegister, siteFinancials } from '@/lib/queries';
import { resolvePeriod, toCSV } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { kind } = await params;
  const q = req.nextUrl.searchParams;
  const project = Number(q.get('project')) || undefined;
  const period = resolvePeriod({ fy: q.get('fy') ?? undefined });
  let rows: Record<string, unknown>[];

  switch (kind) {
    case 'invoices':
      rows = (await listInvoices({ projectId: project })).map((i) => ({
        invoice_no: i.inv_no, date: i.inv_date, project: i.project_name, client: i.client_name, taxable: i.gross_amount, cgst: i.cgst, sgst: i.sgst, igst: i.igst,
        invoice_total: i.invoice_total, retention: i.retention_amount, advance_recovery: i.advance_recovery, tds: i.tds_amount, net_payable: i.net_payable, paid: i.paid, balance: i.balance, status: i.status }));
      break;
    case 'bills':
      rows = (await listBills()).map((b) => ({ bill_no: b.bill_no, date: b.bill_date, vendor: b.vendor_name, taxable: b.taxable, cgst: b.cgst, sgst: b.sgst, igst: b.igst, total: b.total, tds: b.tds_amount, net_payable: b.net_payable, paid: b.paid, balance: b.balance, status: b.status }));
      break;
    case 'expenses':
      {
        const [ex, pr, vn] = await Promise.all([find<any>('expenses'), find<any>('projects'), find<any>('vendors')]);
        rows = ex.sort((x, y) => x.exp_date.localeCompare(y.exp_date)).map((e) => ({
          date: e.exp_date, site: pr.find((p) => p.id === e.project_id)?.code ?? '', category: e.category, description: e.description,
          vendor: vn.find((v) => v.id === e.vendor_id)?.name ?? '', amount: e.amount, cgst: e.cgst, sgst: e.sgst, igst: e.igst, total: e.total, paid_mode: e.paid_mode }));
      }
      break;
    case 'boq':
      rows = (await find<any>('boq_items', { project_id: project ?? 0 })).sort((x, y) => x.sort - y.sort || x.id - y.id).map((i) => ({
        item_no: i.item_no, description: i.description, hsn_sac: i.hsn_sac, unit: i.unit, quantity: i.quantity, material_rate: i.unit_rate, labour_rate: i.labour_rate, client_rate: i.client_rate,
        estimated_cost: i.quantity * (i.unit_rate + i.labour_rate) }));
      break;
    case 'site-pnl':
      rows = (await siteFinancials({ from: period.from, to: period.to })).map((s) => ({ code: s.code, project: s.name, income: s.income, material: s.material_cost, labour: s.labour_cost, subcontract: s.subcontract_cost, other: s.other_cost, total_cost: s.actual, profit: s.profit, budget: s.budget }));
      break;
    case 'sales-register':
      rows = await salesRegister(period.from, period.to);
      break;
    case 'purchase-register':
      rows = await purchaseRegister(period.from, period.to);
      break;
    default:
      return new NextResponse('Not found', { status: 404 });
  }
  return new NextResponse('﻿' + toCSV(rows), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${kind}.csv"` },
  });
}
