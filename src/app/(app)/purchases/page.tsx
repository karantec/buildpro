import Link from 'next/link';
import { Download, Plus } from 'lucide-react';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, FilterBar, PageHeader, SelectField, StatCard, StatusBadge } from '@/components/ui';
import { addVendorPayment, deleteVendorPayment } from '@/lib/actions/purchases';
import { find } from '@/lib/db';
import { listBills, projectOptions, vendorOptions } from '@/lib/queries';
import { PAYMENT_MODES, amt, fmtDate, inr, today } from '@/lib/utils';

export const metadata = { title: 'Vendor Bills' };

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ vendor?: string; project?: string }> }) {
  const sp = await searchParams;
  const vendorId = Number(sp.vendor) || undefined;
  const projectId = Number(sp.project) || undefined;
  const bills = await listBills({ vendorId, projectId });
  const vendors = await vendorOptions();
  const projectList = await projectOptions();
  const open = bills.filter((b) => b.balance > 0.5);
  const vmap = new Map(vendors.map((v) => [v.id, v.name]));
  const billMap = new Map(bills.map((x) => [x.id, x.bill_no]));
  const payments = (await find<any>('vendor_payments', vendorId ? { vendor_id: vendorId } : {})).sort((x, y) => y.pay_date.localeCompare(x.pay_date) || y.id - x.id).slice(0, 30)
    .map((p) => ({ ...p, vendor: vmap.get(p.vendor_id), bill_no: p.bill_id ? billMap.get(p.bill_id) : null }));
  const sum = (k: string) => bills.reduce((s, b) => s + b[k], 0);

  return (
    <>
      <PageHeader title="Vendor Bills & Payments" subtitle="Purchases, subcontractor bills with payment tracking."
        actions={<>
          <a href="/api/export/bills" className="btn-ghost"><Download className="h-4 w-4" /> CSV</a>
          <Link href="/purchases/new" className="btn-primary"><Plus className="h-4 w-4" /> New bill</Link>
        </>} />
      <FilterBar reset="/purchases">
        <SelectField label="Vendor" name="vendor" placeholder="All vendors" defaultValue={vendorId ?? ''} options={vendors.map((v) => ({ value: v.id, label: v.name }))} />
        <SelectField label="Site" name="project" placeholder="All sites" defaultValue={projectId ?? ''} options={projectList.map((p) => ({ value: p.id, label: p.code }))} />
      </FilterBar>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Billed (ex-GST)" value={inr(sum('taxable'))} />
        <StatCard label="GST input" value={inr(sum('cgst') + sum('sgst') + sum('igst'))} />
        <StatCard label="Paid" value={inr(sum('paid'))} />
        <StatCard label="Payable" value={inr(sum('balance'))} tone={sum('balance') > 0 ? 'warn' : undefined} />
      </div>

      <Card title="Make a payment" className="mb-6">
        <ActionForm action={addVendorPayment} submitLabel="Record payment" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <SelectField label="Against bill" name="bill_id" placeholder="— On account (advance) —" className="lg:col-span-2"
              options={open.map((b) => ({ value: b.id, label: `${b.vendor_name} · ${b.bill_no} · bal ${amt(b.balance)}` }))} />
            <SelectField label="Vendor (if on account)" name="vendor_id" placeholder="— From bill —" options={vendors.map((v) => ({ value: v.id, label: v.name }))} className="lg:col-span-2" />
            <Field label="Date" name="pay_date" type="date" required defaultValue={today()} />
            <Field label="Amount (₹)" name="amount" type="number" min={0} required />
            <SelectField label="Mode" name="mode" options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} />
            <Field label="Reference" name="ref" className="lg:col-span-2" />
            <Field label="Note" name="note" className="lg:col-span-3" />
          </div>
        </ActionForm>
      </Card>

      <Card title="Bills" className="mb-6" pad={false}>
        {bills.length === 0 ? <Empty>No vendor bills yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Bill</th><th>Date</th><th>Vendor</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">TDS</th><th className="num">Net payable</th><th className="num">Balance</th><th>Status</th></tr></thead>
              <tbody>
                {bills.map((b) => (
                  <tr key={b.id}>
                    <td><Link href={`/purchases/${b.id}`} className="font-semibold hover:underline">{b.bill_no}</Link></td>
                    <td className="whitespace-nowrap">{fmtDate(b.bill_date)}</td><td>{b.vendor_name}</td>
                    <td className="num">{amt(b.taxable)}</td><td className="num">{amt(b.cgst + b.sgst + b.igst)}</td><td className="num">{amt(b.tds_amount)}</td>
                    <td className="num">{amt(b.net_payable)}</td><td className="num font-semibold">{amt(b.balance)}</td><td><StatusBadge status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Recent payments" pad={false}>
        {payments.length === 0 ? <Empty>No payments yet.</Empty> : (
          <table className="tbl">
            <thead><tr><th>Date</th><th>Vendor</th><th>Bill</th><th>Mode / ref</th><th className="num">Amount</th><th /></tr></thead>
            <tbody>
              {payments.map((p) => (
                <tr key={p.id}><td className="whitespace-nowrap">{fmtDate(p.pay_date)}</td><td className="font-medium">{p.vendor}</td><td>{p.bill_no ?? <span className="text-slate-400">On account</span>}</td><td>{p.mode} {p.ref}</td><td className="num font-semibold">{amt(p.amount)}</td><td className="text-right"><DeleteButton action={deleteVendorPayment} id={p.id} /></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
