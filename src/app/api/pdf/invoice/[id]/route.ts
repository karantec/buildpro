import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { byId, find } from '@/lib/db';
import { Pdf, money, pdfResponse } from '@/lib/pdf';
import { getCompany } from '@/lib/queries';
import { amountInWords, fmtDate, qtyFmt, r2, stateLabel } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await params;
  const inv = await byId<any>('invoices', Number(id));
  if (!inv) return new NextResponse('Not found', { status: 404 });
  const [co, p, c, receipts] = await Promise.all([getCompany(), byId<any>('projects', inv.project_id), byId<any>('clients', inv.client_id), find<any>('client_receipts', { invoice_id: inv.id })]);
  const paid = receipts.reduce((s, r) => s + r.amount, 0);
  const pdf = new Pdf();
  pdf.header(co, 'TAX INVOICE' + (inv.inv_type === 'FINAL' ? ' (Final bill)' : ` (RA bill ${inv.ra_no})`), `Invoice ${inv.inv_no}  ·  Date ${fmtDate(inv.inv_date)}${inv.due_date ? '  ·  Due ' + fmtDate(inv.due_date) : ''}`);
  pdf.kv([
    ['Billed to', c?.name ?? ''], ['Client GSTIN', c?.gstin ?? ''], ['Client address', c?.address ?? ''], ['Client state', c?.state_code ? stateLabel(c.state_code) : ''],
    ['Project', `${p?.code ?? ''} ${p?.name ?? ''}`], ['Site', p?.location ?? ''],
  ]);
  pdf.table(
    [{ key: 'no', label: 'No.', w: 30 }, { key: 'desc', label: 'Description', w: 190 }, { key: 'unit', label: 'Unit', w: 35 }, { key: 'prev', label: 'Prev qty', w: 50, align: 'right' },
      { key: 'qty', label: 'This bill', w: 50, align: 'right' }, { key: 'rate', label: 'Rate', w: 60, align: 'right' }, { key: 'amt', label: 'Amount', w: 75, align: 'right' }],
    (inv.lines ?? []).map((l: any) => ({ no: l.item_no, desc: l.description + (l.hsn_sac ? ` (SAC ${l.hsn_sac})` : ''), unit: l.unit, prev: qtyFmt(l.prev_qty), qty: qtyFmt(l.this_qty), rate: money(l.rate).slice(4), amt: money(l.amount).slice(4) })),
  );
  const rows: [string, number][] = [['Gross amount', inv.gross_amount]];
  if (inv.igst > 0) rows.push([`IGST @ ${inv.gst_rate}%`, inv.igst]);
  else rows.push([`CGST @ ${inv.gst_rate / 2}%`, inv.cgst], [`SGST @ ${inv.gst_rate / 2}%`, inv.sgst]);
  if (inv.round_off) rows.push(['Round off', inv.round_off]);
  rows.push(['Invoice total', inv.invoice_total]);
  if (inv.retention_amount) rows.push([`Less: Retention @ ${inv.retention_pct}%`, -inv.retention_amount]);
  if (inv.advance_recovery) rows.push(['Less: Advance recovery', -inv.advance_recovery]);
  if (inv.tds_amount) rows.push([`Less: TDS @ ${inv.tds_pct}%`, -inv.tds_amount]);
  if (inv.other_deduction) rows.push([`Less: ${inv.other_deduction_note || 'Other deduction'}`, -inv.other_deduction]);
  rows.push(['NET PAYABLE', inv.net_payable], ['Received so far', paid], ['Balance due', r2(inv.net_payable - paid)]);
  pdf.table([{ key: 'k', label: '', w: 365 }, { key: 'v', label: 'Rs.', w: 125, align: 'right' }], rows.map(([k, v]) => ({ k, v: (v < 0 ? '-' : '') + money(Math.abs(v)).slice(4) })));
  pdf.text('Amount in words: ' + amountInWords(inv.invoice_total), 8.5);
  pdf.gap();
  if (co.bank_name) pdf.text(`Bank: ${co.bank_name}  ·  A/c ${co.bank_account ?? ''}  ·  IFSC ${co.bank_ifsc ?? ''}`, 8.5);
  if (co.terms) { pdf.gap(0.3); pdf.text(co.terms, 8, '#666'); }
  return pdfResponse(await pdf.end(), `${inv.inv_no.replace(/\//g, '-')}.pdf`);
}
