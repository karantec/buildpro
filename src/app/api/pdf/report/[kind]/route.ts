import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth';
import { Pdf, money, pdfResponse } from '@/lib/pdf';
import { getCompany, gstMonthly, listBills, listInvoices, siteFinancials, sumFin } from '@/lib/queries';
import { fmtDate, resolvePeriod } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { kind } = await params;
  const q = req.nextUrl.searchParams;
  const period = resolvePeriod({ fy: q.get('fy') ?? undefined, from: q.get('from') ?? undefined, to: q.get('to') ?? undefined } as any);
  const co = await getCompany();
  const m = (n: number) => money(n).slice(4);
  const sub = `${fmtDate(period.from)} to ${fmtDate(period.to)}`;
  const pdf = new Pdf(true);

  if (kind === 'site-pnl') {
    const rows = await siteFinancials({ from: period.from, to: period.to });
    const t = sumFin(rows);
    const col = (k: string) => (rows as any[]).reduce((a, r) => a + (r[k] ?? 0), 0);
    pdf.header(co, 'SITE-WISE INCOME, EXPENSE & PROFIT', sub);
    pdf.table(
      [{ key: 'p', label: 'Project', w: 170 }, { key: 'inc', label: 'Income', w: 75, align: 'right' }, { key: 'mat', label: 'Material', w: 70, align: 'right' }, { key: 'lab', label: 'Labour', w: 65, align: 'right' },
        { key: 'eq', label: 'Equipment', w: 65, align: 'right' }, { key: 'sub', label: 'Subcontract', w: 70, align: 'right' }, { key: 'oth', label: 'Other', w: 60, align: 'right' }, { key: 'cost', label: 'Total cost', w: 75, align: 'right' },
        { key: 'prof', label: 'Profit', w: 75, align: 'right' }, { key: 'bud', label: 'Budget', w: 70, align: 'right' }],
      rows.map((s: any) => ({ p: `${s.code} ${s.name}`, inc: m(s.income), mat: m(s.material_cost), lab: m(s.labour_cost), eq: m(s.equipment_cost ?? 0), sub: m(s.subcontract_cost), oth: m(s.other_cost), cost: m(s.actual), prof: m(s.profit), bud: m(s.budget) })),
      [{ p: 'TOTAL', inc: m(t.income), mat: m(col('material_cost')), lab: m(col('labour_cost')), eq: m(col('equipment_cost')), sub: m(col('subcontract_cost')), oth: m(col('other_cost')), cost: m(t.actual), prof: m(t.profit), bud: m(t.budget) }],
    );
  } else if (kind === 'receivables') {
    const open = (await listInvoices()).filter((i) => i.balance > 0.5);
    pdf.header(co, 'OUTSTANDING RECEIVABLES', 'As on ' + fmtDate(new Date().toISOString().slice(0, 10)));
    pdf.table([{ key: 'c', label: 'Client', w: 140 }, { key: 'n', label: 'Invoice', w: 100 }, { key: 'd', label: 'Date', w: 60 }, { key: 'du', label: 'Due', w: 60 }, { key: 'net', label: 'Net payable', w: 80, align: 'right' }, { key: 'b', label: 'Balance', w: 80, align: 'right' }],
      open.map((i) => ({ c: i.client_name, n: i.inv_no, d: fmtDate(i.inv_date), du: fmtDate(i.due_date), net: m(i.net_payable), b: m(i.balance) })), [{ c: 'TOTAL', b: m(open.reduce((s, i) => s + i.balance, 0)) }]);
  } else if (kind === 'payables') {
    const open = (await listBills()).filter((b) => b.balance > 0.5);
    pdf.header(co, 'OUTSTANDING PAYABLES', 'As on ' + fmtDate(new Date().toISOString().slice(0, 10)));
    pdf.table([{ key: 'v', label: 'Vendor', w: 140 }, { key: 'n', label: 'Bill', w: 100 }, { key: 'd', label: 'Date', w: 60 }, { key: 'du', label: 'Due', w: 60 }, { key: 'net', label: 'Net payable', w: 80, align: 'right' }, { key: 'b', label: 'Balance', w: 80, align: 'right' }],
      open.map((b) => ({ v: b.vendor_name, n: b.bill_no, d: fmtDate(b.bill_date), du: fmtDate(b.due_date), net: m(b.net_payable), b: m(b.balance) })), [{ v: 'TOTAL', b: m(open.reduce((s, b) => s + b.balance, 0)) }]);
  } else if (kind === 'gst') {
    const months: any[] = await gstMonthly(period.from, period.to);
    pdf.header(co, 'GST SUMMARY (OUTPUT vs INPUT)', sub);
    const keys = Object.keys(months[0] ?? {});
    pdf.table(keys.map((k) => ({ key: k, label: k.replace(/_/g, ' '), w: 1, align: k === 'month' || k === 'ym' ? ('left' as const) : ('right' as const) })),
      months.map((r) => Object.fromEntries(keys.map((k) => [k, typeof r[k] === 'number' ? m(r[k]) : String(r[k] ?? '')]))));
  } else return new NextResponse('Not found', { status: 404 });
  return pdfResponse(await pdf.end(), `${kind}.pdf`);
}
