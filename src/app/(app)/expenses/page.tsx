import Link from 'next/link';
import { Download } from 'lucide-react';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, FilterBar, PageHeader, SelectField, StatCard } from '@/components/ui';
import { deleteExpense, saveExpense } from '@/lib/actions/expenses';
import { find } from '@/lib/db';
import { projectOptions, vendorOptions } from '@/lib/queries';
import { GST_SLABS, PAYMENT_MODES, amt, fmtDate, inr, today } from '@/lib/utils';

export const metadata = { title: 'Site Expenses' };
const CATS = ['Site Overheads', 'Transport', 'Fuel', 'Equipment Rent', 'Tools & Consumables', 'Electricity & Water', 'Safety', 'Food & Accommodation', 'Permits & Fees', 'Repairs', 'Office', 'Miscellaneous'];

export default async function ExpensesPage({ searchParams }: { searchParams: Promise<{ project?: string; category?: string; edit?: string }> }) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const projects = await projectOptions();
  const vendorList = await vendorOptions();
  const pmap = new Map(projects.map((p) => [p.id, p.code]));
  const vmap = new Map(vendorList.map((v) => [v.id, v.name]));
  const all = await find<any>('expenses', projectId ? { project_id: projectId } : {});
  const rows = all.filter((e) => !sp.category || e.category === sp.category).sort((x, y) => y.exp_date.localeCompare(x.exp_date) || y.id - x.id).slice(0, 200)
    .map((e) => ({ ...e, project_code: e.project_id ? pmap.get(e.project_id) : null, vendor: e.vendor_id ? vmap.get(e.vendor_id) : null }));
  const catSum = new Map<string, number>();
  for (const e of all) catSum.set(e.category, (catSum.get(e.category) ?? 0) + e.amount);
  const byCat = [...catSum].map(([category, amount]) => ({ category, amount })).sort((x, y) => y.amount - x.amount);
  const editing = sp.edit ? rows.find((r) => r.id === Number(sp.edit)) : undefined;
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const gst = rows.reduce((s, r) => s + r.cgst + r.sgst + r.igst, 0);

  return (
    <>
      <PageHeader title="Site Expenses" subtitle="Direct site and overhead expenses outside vendor bills and wages."
        actions={<><Link href="/expenses/equipment" className="btn-primary">JCB / equipment hire</Link><a href="/api/export/expenses" className="btn-ghost"><Download className="h-4 w-4" /> CSV</a></>} />
      <FilterBar reset="/expenses">
        <SelectField label="Site" name="project" placeholder="All sites" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: p.code }))} />
        <SelectField label="Category" name="category" placeholder="All categories" defaultValue={sp.category ?? ''} options={CATS.map((c) => ({ value: c, label: c }))} />
      </FilterBar>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Expenses (ex-GST)" value={inr(total)} sub={`${rows.length} entries`} /><StatCard label="GST paid" value={inr(gst)} />
        {byCat[0] && <StatCard label="Top category" value={byCat[0].category} sub={inr(byCat[0].amount)} />}
      </div>

      <Card title={editing ? 'Edit expense' : 'Add expense'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveExpense} resetOnSuccess={!editing} submitLabel={editing ? 'Save expense' : 'Add expense'}
          footer={editing ? <Link href="/expenses" className="btn-ghost">Cancel</Link> : undefined}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Date" name="exp_date" type="date" required defaultValue={editing?.exp_date ?? today()} />
            <SelectField label="Site" name="project_id" placeholder="Head office / general" defaultValue={editing?.project_id ?? projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: p.code }))} />
            <SelectField label="Category" name="category" required options={CATS.map((c) => ({ value: c, label: c }))} defaultValue={editing?.category ?? 'Site Overheads'} />
            <Field label="Description" name="description" required defaultValue={editing?.description} className="lg:col-span-3" />
            <SelectField label="Vendor" name="vendor_id" placeholder="— None —" defaultValue={editing?.vendor_id ?? ''} options={vendorList.map((v) => ({ value: v.id, label: v.name }))} className="lg:col-span-2" />
            <Field label="Amount ex-GST (₹)" name="amount" type="number" min={0} required defaultValue={editing?.amount} />
            <SelectField label="GST %" name="gst_rate" options={GST_SLABS.map((g) => ({ value: g, label: `${g}%` }))} defaultValue={editing?.gst_rate ?? 0} />
            <SelectField label="Paid by" name="paid_mode" options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} defaultValue={editing?.paid_mode ?? 'Cash'} />
            <Field label="Reference / bill no." name="ref" defaultValue={editing?.ref} />
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" name="itc_eligible" defaultChecked={!!editing?.itc_eligible} className="h-4 w-4 rounded border-slate-300" /> ITC eligible</label>
          </div>
        </ActionForm>
      </Card>

      <Card pad={false}>
        {rows.length === 0 ? <Empty>No expenses recorded.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Site</th><th>Category</th><th>Description</th><th>Vendor</th><th className="num">Amount</th><th className="num">GST</th><th className="num">Total</th><th /></tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap">{fmtDate(e.exp_date)}</td><td>{e.project_code ?? 'General'}</td><td>{e.category}</td><td>{e.description}</td><td>{e.vendor ?? '—'}</td>
                    <td className="num">{amt(e.amount)}</td><td className="num">{amt(e.cgst + e.sgst + e.igst)}</td><td className="num font-semibold">{amt(e.total)}</td>
                    <td className="whitespace-nowrap text-right"><Link href={`/expenses?edit=${e.id}`} className="link mr-3 text-xs">Edit</Link><DeleteButton action={deleteExpense} id={e.id} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
