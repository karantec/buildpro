import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeleteButton, PrintButton } from '@/components/forms';
import { StatusBadge } from '@/components/ui';
import { deleteInvoice } from '@/lib/actions/billing';
import { byId, find } from '@/lib/db';
import { getCompany, invoiceStatus } from '@/lib/queries';
import { amountInWords, amt, fmtDate, qtyFmt, r2, stateLabel } from '@/lib/utils';

export const metadata = { title: 'Invoice' };

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const base = await byId<any>('invoices', Number(id));
  if (!base) notFound();
  const [p, c, co, receipts] = await Promise.all([byId<any>('projects', base.project_id), byId<any>('clients', base.client_id), getCompany(), find<any>('client_receipts', { invoice_id: base.id })]);
  const inv = { ...base, project_name: p?.name, project_code: p?.code, location: p?.location, pos: p?.state_code, client_name: c?.name, client_gstin: c?.gstin, client_address: c?.address, client_state: c?.state_code };
  const lines: any[] = (base.lines ?? []).map((l: any, i: number) => ({ id: i, ...l }));
  receipts.sort((x, y) => x.rcpt_date.localeCompare(y.rcpt_date));
  const paid = receipts.reduce((s, r) => s + r.amount, 0);
  const balance = r2(inv.net_payable - paid);
  const status = invoiceStatus(inv.net_payable, paid, inv.due_date);
  const intra = inv.igst === 0;

  return (
    <>
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href="/billing" className="btn-ghost">← All invoices</Link>
        <div className="flex items-center gap-3"><StatusBadge status={status} /><a href={`/api/pdf/invoice/${inv.id}`} className="btn-primary">Download PDF</a><PrintButton />
          <DeleteButton action={deleteInvoice} id={inv.id} label="Delete invoice" message={`Delete ${inv.inv_no}? Quantities billed will be released.`} /></div>
      </div>

      <article className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-8 shadow-sm print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div>
            <h1 className="text-xl font-bold">{co.name}</h1>
            <p className="max-w-sm whitespace-pre-line text-sm text-slate-600">{co.address}</p>
            <p className="mt-1 text-sm text-slate-600">{co.gstin && <>GSTIN: <b>{co.gstin}</b></>} {co.pan && <>· PAN: {co.pan}</>}</p>
            <p className="text-sm text-slate-600">{co.phone} {co.email}</p>
          </div>
          <div className="text-right">
            <div className="text-lg font-bold uppercase tracking-wide">Tax Invoice</div>
            <div className="text-sm">{inv.inv_type === 'FINAL' ? 'Final Bill' : `Running Account Bill No. ${inv.ra_no}`}</div>
            <div className="mt-2 text-sm"><b>{inv.inv_no}</b></div>
            <div className="text-sm text-slate-600">Date: {fmtDate(inv.inv_date)}</div>
            {inv.due_date && <div className="text-sm text-slate-600">Due: {fmtDate(inv.due_date)}</div>}
          </div>
        </header>

        <section className="grid gap-4 py-4 text-sm sm:grid-cols-2">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Billed to</div>
            <div className="font-semibold">{inv.client_name}</div>
            <div className="whitespace-pre-line text-slate-600">{inv.client_address}</div>
            {inv.client_gstin && <div>GSTIN: {inv.client_gstin}</div>}
            {inv.client_state && <div>State: {stateLabel(inv.client_state)}</div>}
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Project</div>
            <div className="font-semibold">{inv.project_name}</div>
            <div className="text-slate-600">{inv.project_code}{inv.location ? ` · ${inv.location}` : ''}</div>
            <div>Place of supply: {stateLabel(inv.pos || co.state_code)}</div>
            {(inv.period_from || inv.period_to) && <div>Work period: {fmtDate(inv.period_from)} – {fmtDate(inv.period_to)}</div>}
          </div>
        </section>

        <table className="tbl">
          <thead><tr><th>#</th><th>Description</th><th>SAC</th><th>Unit</th><th className="num">Prev. qty</th><th className="num">This bill</th><th className="num">Cum. qty</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}><td>{l.item_no}</td><td>{l.description}</td><td>{l.hsn_sac ?? ''}</td><td>{l.unit}</td><td className="num">{qtyFmt(l.prev_qty)}</td><td className="num">{qtyFmt(l.this_qty)}</td><td className="num">{qtyFmt(l.prev_qty + l.this_qty)}</td><td className="num">{amt(l.rate)}</td><td className="num">{amt(l.amount)}</td></tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 ml-auto max-w-sm text-sm">
          <Line l="Taxable value" v={inv.gross_amount} />
          {intra ? (<><Line l={`CGST @ ${inv.gst_rate / 2}%`} v={inv.cgst} /><Line l={`SGST @ ${inv.gst_rate / 2}%`} v={inv.sgst} /></>) : <Line l={`IGST @ ${inv.gst_rate}%`} v={inv.igst} />}
          {inv.round_off !== 0 && <Line l="Round off" v={inv.round_off} />}
          <Line l="Invoice total" v={inv.invoice_total} bold />
          {inv.retention_amount > 0 && <Line l={`Less: Retention ${inv.retention_pct}%`} v={-inv.retention_amount} />}
          {inv.advance_recovery > 0 && <Line l="Less: Advance recovery" v={-inv.advance_recovery} />}
          {inv.tds_amount > 0 && <Line l={`Less: TDS ${inv.tds_pct}%`} v={-inv.tds_amount} />}
          {inv.other_deduction > 0 && <Line l={`Less: ${inv.other_deduction_note || 'Other deduction'}`} v={-inv.other_deduction} />}
          <div className="mt-1 flex justify-between border-t-2 border-slate-900 pt-2 text-base font-bold"><span>Net payable</span><span className="tabular-nums">₹{amt(inv.net_payable)}</span></div>
        </div>

        <p className="mt-4 text-sm"><b>Amount in words (invoice total):</b> {amountInWords(inv.invoice_total)}</p>
        <p className="text-sm"><b>Net payable in words:</b> {amountInWords(inv.net_payable)}</p>

        <footer className="mt-6 grid gap-4 border-t border-slate-200 pt-4 text-sm sm:grid-cols-2">
          <div>
            {co.bank_account && (<><div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bank details</div>
              <div>{co.bank_name}</div><div>A/c: {co.bank_account}</div><div>IFSC: {co.bank_ifsc}</div></>)}
            {co.terms && <p className="mt-3 whitespace-pre-line text-xs text-slate-500">{co.terms}</p>}
          </div>
          <div className="text-right"><div className="mt-10 border-t border-slate-400 pt-1">For {co.name}<br /><span className="text-xs text-slate-500">Authorised signatory</span></div></div>
        </footer>
        {inv.notes && <p className="mt-3 text-xs text-slate-500">Notes: {inv.notes}</p>}
      </article>

      <section className="no-print mx-auto mt-6 max-w-4xl card p-5 text-sm">
        <h2 className="mb-2 font-bold">Payments received</h2>
        {receipts.length === 0 ? <p className="text-slate-500">No payments yet.</p> : (
          <ul className="divide-y divide-slate-100">{receipts.map((r) => <li key={r.id} className="flex justify-between py-1.5"><span>{fmtDate(r.rcpt_date)} · {r.mode} {r.ref}</span><span className="tabular-nums">{amt(r.amount)}</span></li>)}</ul>
        )}
        <div className="mt-3 flex justify-between font-semibold"><span>Balance due</span><span className="tabular-nums">₹{amt(balance)}</span></div>
        {balance > 0.5 && <p className="mt-2"><Link href={`/billing?project=${inv.project_id}`} className="link">Record a payment →</Link></p>}
      </section>
    </>
  );
}

function Line({ l, v, bold }: { l: string; v: number; bold?: boolean }) {
  return <div className={`flex justify-between py-0.5 ${bold ? 'font-semibold' : ''}`}><span>{l}</span><span className="tabular-nums">{v < 0 ? '−' : ''}{amt(Math.abs(v))}</span></div>;
}
