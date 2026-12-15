import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { byId } from '@/lib/db';
import { Pdf, money, pdfResponse } from '@/lib/pdf';
import { getCompany } from '@/lib/queries';
import { fmtDateTime, fmtHours } from '@/lib/utils';

export const dynamic = 'force-dynamic';

export async function GET(_r: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await params;
  const e = await byId<any>('equipment_logs', Number(id));
  if (!e) return new NextResponse('Not found', { status: 404 });
  const [co, p, v] = await Promise.all([getCompany(), byId<any>('projects', e.project_id), e.vendor_id ? byId<any>('vendors', e.vendor_id) : null]);
  const hours = e.end_at ? Math.max(0, (Date.parse(e.end_at + ':00Z') - Date.parse(e.start_at + ':00Z')) / 3600000 - (e.idle_hours ?? 0)) : 0;
  const pdf = new Pdf();
  pdf.header(co, `MACHINE HIRE BILL — ${e.equipment}`, `${p?.code ?? ''} ${p?.name ?? ''}`);
  pdf.kv([['Machine', e.equipment], ['Reg. no.', e.reg_no ?? ''], ['Owner / vendor', v?.name ?? ''], ['Operator', e.operator ?? ''], ['Start', fmtDateTime(e.start_at)], ['End', e.end_at ? fmtDateTime(e.end_at) : 'Running']]);
  pdf.table([{ key: 'k', label: 'Particulars', w: 320 }, { key: 'v', label: 'Value', w: 170, align: 'right' }], [
    { k: 'Idle / breakdown hours deducted', v: String(e.idle_hours ?? 0) },
    { k: 'Worked', v: e.rate_basis === 'HOUR' ? fmtHours(hours) : `${e.qty} day(s)` },
    { k: `Rate per ${e.rate_basis === 'HOUR' ? 'hour' : 'day'}`, v: money(e.rate) },
    { k: 'Amount', v: money(e.amount) }, { k: `GST @ ${e.gst_rate}%`, v: money(e.gst_amount) },
  ], [{ k: 'TOTAL', v: money(e.total) }]);
  if (e.notes) pdf.text(e.notes, 8.5);
  return pdfResponse(await pdf.end(), `equipment-${e.id}.pdf`);
}
