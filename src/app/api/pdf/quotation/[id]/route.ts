import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { byId } from '@/lib/db';
import { Pdf, money, pdfResponse } from '@/lib/pdf';
import { getCompany } from '@/lib/queries';
import { quoteTotals } from '@/lib/quotes';
import { amountInWords, fmtDate, qtyFmt, stateLabel } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await params;
  const q = await byId<any>('quotations', Number(id));
  if (!q) return new NextResponse('Not found', { status: 404 });
  const co = await getCompany();
  const t = quoteTotals(q, co.state_code);
  const st = q.state_code || (q.agency_gstin ? q.agency_gstin.slice(0, 2) : '');
  const pdf = new Pdf();
  pdf.header(co, 'QUOTATION: ' + q.quote_name, `Work: ${q.work_name}  ·  Dated ${fmtDate(q.quote_date)}${q.valid_until ? '  ·  Valid until ' + fmtDate(q.valid_until) : ''}`);
  pdf.kv([['Agency', q.agency_name], ['Agency GSTIN', q.agency_gstin ?? ''], ['Agency address', q.agency_address ?? ''], ['Agency state', st ? stateLabel(st) : ''], ['Status', q.status], ['GST applied', `${q.gst_rate}% ${t.intra ? 'CGST+SGST' : 'IGST'}`]]);
  pdf.table(
    [{ key: 'n', label: '#', w: 24 }, { key: 'm', label: 'Material', w: 200 }, { key: 'h', label: 'HSN', w: 50 }, { key: 'u', label: 'Unit', w: 40 }, { key: 'q', label: 'Qty', w: 50, align: 'right' }, { key: 'r', label: 'Rate', w: 65, align: 'right' }, { key: 'a', label: 'Amount', w: 80, align: 'right' }],
    q.lines.map((l: any, i: number) => ({ n: i + 1, m: l.material_name, h: l.hsn ?? '', u: l.unit, q: qtyFmt(l.qty), r: money(l.rate).slice(4), a: money(l.qty * l.rate).slice(4) })),
    [{ m: 'Taxable value', a: money(t.taxable).slice(4) },
      ...(t.intra ? [{ m: `CGST @ ${q.gst_rate / 2}%`, a: money(t.cgst).slice(4) }, { m: `SGST @ ${q.gst_rate / 2}%`, a: money(t.sgst).slice(4) }] : [{ m: `IGST @ ${q.gst_rate}%`, a: money(t.igst).slice(4) }]),
      { m: 'TOTAL', a: money(t.total).slice(4) }],
  );
  pdf.text('Amount in words: ' + amountInWords(t.total), 8.5);
  if (q.notes) { pdf.gap(); pdf.text(q.notes, 8.5); }
  return pdfResponse(await pdf.end(), `${q.quote_name}.pdf`);
}
