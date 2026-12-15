import Link from 'next/link';
import { Download, Plus } from 'lucide-react';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, FilterBar, PageHeader, SelectField, StatCard, StatusBadge } from '@/components/ui';
import { addReceipt, deleteReceipt } from '@/lib/actions/billing';
import { find } from '@/lib/db';
import { clientLedger, listInvoices, projectOptions } from '@/lib/queries';
import { PAYMENT_MODES, amt, fmtDate, inr, today } from '@/lib/utils';

export const metadata = { title: 'Client Billing' };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || undefined;
  const projects = await projectOptions();
  const invoices = await listInvoices({ projectId });
  const ledgerRows = (await Promise.all(projects.filter((p) => !projectId || p.id === projectId).map(async (p) => ({ p, l: await clientLedger(p.id) })))).filter((x) => x.l.n > 0 || x.l.advance > 0);
  const projByid = new Map(projects.map((p) => [p.id, p]));
  const invByid = new Map(invoices.map((i) => [i.id, i]));
  const rawReceipts = (await find<any>('client_receipts', projectId ? { project_id: projectId } : {})).sort((x, y) => y.rcpt_date.localeCompare(x.rcpt_date) || y.id - x.id).slice(0, 30);
  const docs = await find<any>('documents', { ref_type: 'receipt' });
  const receipts = rawReceipts.map((r) => ({ ...r, project_code: projByid.get(r.project_id)?.code, inv_no: r.invoice_id ? invByid.get(r.invoice_id)?.inv_no : null, docs: docs.filter((d) => d.ref_id === r.id) }));
  const sum = (k: string) => ledgerRows.reduce((s, x) => s + (x.l as any)[k], 0);
  const open = invoices.filter((i) => i.balance > 0.5);

  return (
    <>
      <PageHeader title="Client Billing" subtitle="RA bills, advances, receipts and outstanding balances."
        actions={<>
          <a href={`/api/export/invoices${projectId ? `?project=${projectId}` : ''}`} className="btn-ghost"><Download className="h-4 w-4" /> CSV</a>
          <Link href={`/billing/new${projectId ? `?project=${projectId}` : ''}`} className="btn-primary"><Plus className="h-4 w-4" /> New bill</Link>
        </>} />
      <FilterBar reset="/billing">
        <SelectField label="Project" name="project" placeholder="All projects" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
      </FilterBar>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label="Billed (ex-GST)" value={inr(sum('gross'))} />
        <StatCard label="Invoice value" value={inr(sum('total'))} sub="Incl. GST" />
        <StatCard label="Outstanding" value={inr(sum('outstanding'))} tone={sum('outstanding') > 0 ? 'warn' : undefined} />
        <StatCard label="Advance balance" value={inr(sum('advance_balance'))} />
        <StatCard label="Retention held" value={inr(sum('retention_held'))} />
      </div>

      <Card title="Project running account" className="mb-6" pad={false}>
        {ledgerRows.length === 0 ? <Empty>No billing yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Project</th><th className="num">Gross billed</th><th className="num">GST</th><th className="num">Retention</th><th className="num">Adv. recovered</th><th className="num">TDS</th><th className="num">Net payable</th><th className="num">Received</th><th className="num">Outstanding</th></tr></thead>
              <tbody>
                {ledgerRows.map(({ p, l }) => (
                  <tr key={p.id}>
                    <td className="font-medium"><Link href={`/billing?project=${p.id}`} className="hover:underline">{p.name}</Link><div className="text-xs text-slate-400">{p.code}</div></td>
                    <td className="num">{amt(l.gross)}</td><td className="num">{amt(l.gst)}</td><td className="num">{amt(l.retention)}</td>
                    <td className="num">{amt(l.adv_rec)}</td><td className="num">{amt(l.tds)}</td><td className="num">{amt(l.net)}</td>
                    <td className="num">{amt(l.received)}</td><td className={`num font-semibold ${l.outstanding > 0.5 ? 'text-amber-700' : ''}`}>{amt(l.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Record client payment" className="mb-6">
        <ActionForm action={addReceipt} submitLabel="Record receipt" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <SelectField label="Type" name="kind" options={[{ value: 'RECEIPT', label: 'Payment against bill' }, { value: 'ADVANCE', label: 'Advance (mobilisation)' }, { value: 'RETENTION', label: 'Retention release' }]} />
            <SelectField label="Invoice" name="invoice_id" placeholder="— None (advance / retention) —" className="lg:col-span-2"
              options={open.map((i) => ({ value: i.id, label: `${i.inv_no} · ${i.project_code} · bal ${amt(i.balance)}` }))} />
            <SelectField label="Project (advance / retention)" name="project_id" placeholder="— From invoice —" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: p.code }))} className="lg:col-span-2" />
            <Field label="Date" name="rcpt_date" type="date" required defaultValue={today()} />
            <Field label="Amount (₹)" name="amount" type="number" min={0} required />
            <SelectField label="Mode" name="mode" options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} />
            <Field label="Reference (UTR / cheque)" name="ref" className="lg:col-span-2" />
            <Field label="Note" name="note" className="lg:col-span-2" />
            <label className="block lg:col-span-3"><span className="label">Challan (PDF / image)</span><input type="file" name="challan" accept="application/pdf,image/*" className="input" /></label>
            <label className="block lg:col-span-3"><span className="label">GST bill (PDF / image)</span><input type="file" name="gst_bill" accept="application/pdf,image/*" className="input" /></label>
          </div>
        </ActionForm>
      </Card>

      <Card title="Invoices" className="mb-6" pad={false}>
        {invoices.length === 0 ? <Empty>No invoices yet. <Link href="/billing/new" className="link">Create the first bill</Link>.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Invoice</th><th>Date</th><th>Project</th><th>Type</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Net payable</th><th className="num">Balance</th><th>Status</th></tr></thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td><Link href={`/billing/${i.id}`} className="font-semibold hover:underline">{i.inv_no}</Link></td>
                    <td className="whitespace-nowrap">{fmtDate(i.inv_date)}</td>
                    <td>{i.project_name}<div className="text-xs text-slate-400">{i.client_name}</div></td>
                    <td>{i.inv_type === 'FINAL' ? 'Final' : `RA-${i.ra_no}`}</td>
                    <td className="num">{amt(i.gross_amount)}</td><td className="num">{amt(i.gst_total)}</td><td className="num">{amt(i.net_payable)}</td>
                    <td className="num font-semibold">{amt(i.balance)}</td><td><StatusBadge status={i.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Recent receipts" pad={false}>
        {receipts.length === 0 ? <Empty>No receipts yet.</Empty> : (
          <table className="tbl">
            <thead><tr><th>Date</th><th>Project</th><th>Type</th><th>Against</th><th>Mode / ref</th><th className="num">Amount</th><th /></tr></thead>
            <tbody>
              {receipts.map((r) => (
                <tr key={r.id}><td className="whitespace-nowrap">{fmtDate(r.rcpt_date)}</td><td>{r.project_code}</td><td className="capitalize">{r.kind.toLowerCase()}</td><td>{r.inv_no ?? '—'}</td><td>{r.mode} {r.ref}{r.docs.map((d: any) => <a key={d.id} href={`/api/files/${d.id}`} target="_blank" className="link ml-2 text-xs">{d.kind === 'GST_BILL' ? 'GST bill' : 'Challan'}</a>)}</td><td className="num font-semibold">{amt(r.amount)}</td><td className="text-right"><DeleteButton action={deleteReceipt} id={r.id} /></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
