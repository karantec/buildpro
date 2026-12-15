import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download } from 'lucide-react';
import { ActionForm, DeleteButton, PrintButton } from '@/components/forms';
import { Badge } from '@/components/ui';
import { deleteQuotation, setQuotationStatus } from '@/lib/actions/quotations';
import { byId } from '@/lib/db';
import { getCompany } from '@/lib/queries';
import { quoteTotals } from '@/lib/quotes';
import { amountInWords, amt, fmtDate, qtyFmt, stateLabel } from '@/lib/utils';

export const metadata = { title: 'Quotation' };

export default async function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const q = await byId<any>('quotations', Number(id));
  if (!q) notFound();
  const co = await getCompany();
  const t = quoteTotals(q, co.state_code);
  const proj = q.project_id ? await byId<any>('projects', q.project_id) : null;
  const st = q.state_code || (q.agency_gstin ? q.agency_gstin.slice(0, 2) : '');
  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/quotations" className="btn-ghost">← All quotations</Link>
        <div className="flex flex-wrap items-center gap-3">
          <Badge tone={q.status === 'Accepted' ? 'green' : q.status === 'Rejected' ? 'red' : 'slate'}>{q.status}</Badge>
          {['Accepted', 'Rejected'].filter((s) => s !== q.status).map((s) => (
            <ActionForm key={s} action={setQuotationStatus} submitLabel={`Mark ${s}`} submitClass="btn-ghost"><input type="hidden" name="id" value={q.id} /><input type="hidden" name="status" value={s} /></ActionForm>
          ))}
          <Link href={`/quotations/new?edit=${q.id}`} className="btn-ghost">Edit</Link>
          <Link href={`/quotations/new?work=${encodeURIComponent(q.work_name)}`} className="btn-ghost">Add another for this work</Link>
          <a href={`/api/pdf/quotation/${q.id}`} className="btn-ghost"><Download className="h-4 w-4" /> PDF</a>
          <PrintButton label="Print" />
          <DeleteButton action={deleteQuotation} id={q.id} label="Delete" message={`Delete ${q.quote_name}?`} />
        </div>
      </div>
      <article className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <header className="border-b-2 border-slate-900 pb-4">
          <div className="text-xs font-semibold uppercase tracking-widest text-slate-400">Quotation</div>
          <h1 className="text-xl font-bold">{q.quote_name}</h1>
          <div className="text-sm text-slate-600">For work: <b>{q.work_name}</b>{proj && <> · Project {proj.code}</>}</div>
          <div className="mt-1 text-sm text-slate-500">Dated {fmtDate(q.quote_date)}{q.valid_until && <> · Valid until {fmtDate(q.valid_until)}</>}</div>
        </header>
        <section className="my-5 grid gap-6 sm:grid-cols-2">
          <div>
            <div className="text-xs font-semibold uppercase text-slate-400">Agency</div>
            <div className="text-base font-semibold">{q.agency_name}</div>
            {q.agency_address && <div className="whitespace-pre-line text-sm text-slate-600">{q.agency_address}</div>}
            {q.agency_gstin && <div className="font-mono text-sm">GSTIN {q.agency_gstin}</div>}
            {st && <div className="text-sm text-slate-500">State: {stateLabel(st)}</div>}
          </div>
          <div>
            <div className="text-xs font-semibold uppercase text-slate-400">Billed to</div>
            <div className="text-base font-semibold">{co.name}</div>
            {co.gstin && <div className="font-mono text-sm">GSTIN {co.gstin}</div>}
            <div className="text-sm text-slate-500">State: {stateLabel(co.state_code)} — GST charged as {t.intra ? 'CGST + SGST (same state)' : 'IGST (other state)'}</div>
          </div>
        </section>
        <table className="tbl">
          <thead><tr><th>#</th><th>Material</th><th>HSN</th><th>Unit</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {q.lines.map((l: any, i: number) => <tr key={i}><td>{i + 1}</td><td className="font-medium">{l.material_name}</td><td>{l.hsn ?? '—'}</td><td>{l.unit}</td><td className="num">{qtyFmt(l.qty)}</td><td className="num">{amt(l.rate)}</td><td className="num">{amt(l.qty * l.rate)}</td></tr>)}
          </tbody>
          <tfoot>
            <tr><td colSpan={6}>Taxable value</td><td className="num">{amt(t.taxable)}</td></tr>
            {t.intra ? <><tr><td colSpan={6}>CGST @ {q.gst_rate / 2}%</td><td className="num">{amt(t.cgst)}</td></tr><tr><td colSpan={6}>SGST @ {q.gst_rate / 2}%</td><td className="num">{amt(t.sgst)}</td></tr></>
              : <tr><td colSpan={6}>IGST @ {q.gst_rate}%</td><td className="num">{amt(t.igst)}</td></tr>}
            <tr><td colSpan={6}>Total</td><td className="num">{amt(t.total)}</td></tr>
          </tfoot>
        </table>
        <p className="mt-3 text-sm text-slate-600">{amountInWords(t.total)}</p>
        {q.notes && <p className="mt-4 whitespace-pre-line text-sm text-slate-600">{q.notes}</p>}
      </article>
    </>
  );
}
