import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { byId } from '@/lib/db';
import { Pdf, money, pdfResponse } from '@/lib/pdf';
import { clientLedger, getCompany, listInvoices } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';

export const dynamic = 'force-dynamic';

/** Total bill statement for a project: every bill raised, receipts and the outstanding balance. */
export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await params;
  const p = await byId<any>('projects', Number(id));
  if (!p) return new NextResponse('Not found', { status: 404 });
  const [co, client, invs, l] = await Promise.all([getCompany(), p.client_id ? byId<any>('clients', p.client_id) : null, listInvoices({ projectId: p.id }), clientLedger(p.id)]);
  const pdf = new Pdf(true);
  pdf.header(co, 'PROJECT BILL STATEMENT', `${p.code} · ${p.name}${client ? ' · ' + client.name : ''}`);
  const m = (n: number) => money(n).slice(4);
  pdf.table(
    [{ key: 'no', label: 'Invoice', w: 90 }, { key: 'date', label: 'Date', w: 60 }, { key: 'type', label: 'Type', w: 45 }, { key: 'gross', label: 'Taxable', w: 75, align: 'right' }, { key: 'gst', label: 'GST', w: 65, align: 'right' },
      { key: 'ret', label: 'Retention', w: 65, align: 'right' }, { key: 'adv', label: 'Adv. rec.', w: 65, align: 'right' }, { key: 'tds', label: 'TDS', w: 55, align: 'right' }, { key: 'net', label: 'Net payable', w: 80, align: 'right' },
      { key: 'paid', label: 'Received', w: 75, align: 'right' }, { key: 'bal', label: 'Balance', w: 75, align: 'right' }],
    invs.sort((a, b) => a.inv_date.localeCompare(b.inv_date)).map((i) => ({ no: i.inv_no, date: fmtDate(i.inv_date), type: i.inv_type === 'FINAL' ? 'Final' : `RA-${i.ra_no}`, gross: m(i.gross_amount), gst: m(i.gst_total), ret: m(i.retention_amount),
      adv: m(i.advance_recovery), tds: m(i.tds_amount), net: m(i.net_payable), paid: m(i.paid), bal: m(i.balance) })),
    [{ no: 'TOTAL', gross: m(l.gross), gst: m(l.gst), ret: m(l.retention), adv: m(l.adv_rec), tds: m(l.tds), net: m(l.net), paid: m(l.received), bal: m(l.outstanding) }],
  );
  pdf.kv([['Total billed (ex-GST)', money(l.gross)], ['Total with GST', money(l.total)], ['Received (incl. advance)', money(l.received)], ['Outstanding', money(l.outstanding)], ['Advance balance', money(l.advance_balance)], ['Retention held', money(l.retention_held)]], 3);
  return pdfResponse(await pdf.end(), `${p.code}-bill-statement.pdf`);
}
