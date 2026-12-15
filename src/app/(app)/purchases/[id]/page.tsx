import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DeleteButton } from '@/components/forms';
import { Card, PageHeader, StatusBadge } from '@/components/ui';
import { deleteBill } from '@/lib/actions/purchases';
import { byId, find } from '@/lib/db';
import { listBills } from '@/lib/queries';
import { amt, fmtDate, qtyFmt } from '@/lib/utils';

export const metadata = { title: 'Vendor bill' };

export default async function BillPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b0 = await byId<any>('vendor_bills', Number(id));
  if (!b0) notFound();
  const [v, projects, materials, payments] = await Promise.all([byId<any>('vendors', b0.vendor_id), find<any>('projects'), find<any>('materials'), find<any>('vendor_payments', { bill_id: b0.id })]);
  const bill = { ...b0, vendor: v?.name, gstin: v?.gstin };
  const lines: any[] = (b0.lines ?? []).map((l: any, i: number) => ({ id: i, ...l, project_code: projects.find((p) => p.id === l.project_id)?.code, material: materials.find((m) => m.id === l.material_id)?.name }));
  payments.sort((x, y) => x.pay_date.localeCompare(y.pay_date));
  const status = (await listBills({ vendorId: bill.vendor_id })).find((x) => x.id === bill.id);
  return (
    <>
      <PageHeader title={`Bill ${bill.bill_no}`} subtitle={`${bill.vendor}${bill.gstin ? ' · ' + bill.gstin : ''} · ${fmtDate(bill.bill_date)}`}
        actions={<>{status && <StatusBadge status={status.status} />}<Link href="/purchases" className="btn-ghost">Back</Link><DeleteButton action={deleteBill} id={bill.id} label="Delete bill" message="Delete this bill and the stock it received?" /></>} />
      <Card pad={false} className="mb-6">
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Description</th><th>Site</th><th>Head</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">GST</th><th className="num">Taxable</th></tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.id}><td className="font-medium">{l.description}{l.hsn_sac && <span className="ml-2 text-xs text-slate-400">HSN {l.hsn_sac}</span>}</td><td>{l.project_code ?? (l.material_id ? 'Store' : '—')}</td><td>{l.cost_head}</td><td className="num">{qtyFmt(l.qty)} {l.unit}</td><td className="num">{amt(l.rate)}</td><td className="num">{l.gst_rate}%</td><td className="num">{amt(l.taxable)}</td></tr>
              ))}
            </tbody>
            <tfoot>
              <tr><td colSpan={6}>Taxable</td><td className="num">{amt(bill.taxable)}</td></tr>
              <tr><td colSpan={6}>{bill.igst > 0 ? 'IGST' : 'CGST + SGST'}</td><td className="num">{amt(bill.cgst + bill.sgst + bill.igst)}</td></tr>
              <tr><td colSpan={6}>Bill total</td><td className="num">{amt(bill.total)}</td></tr>
              <tr><td colSpan={6}>Less TDS {bill.tds_pct}%</td><td className="num">−{amt(bill.tds_amount)}</td></tr>
              <tr><td colSpan={6}>Net payable</td><td className="num">{amt(bill.net_payable)}</td></tr>
            </tfoot>
          </table>
        </div>
      </Card>
      <Card title="Payments">
        {payments.length === 0 ? <p className="text-sm text-slate-500">No payments recorded.</p> : (
          <ul className="divide-y divide-slate-100 text-sm">{payments.map((p) => <li key={p.id} className="flex justify-between py-2"><span>{fmtDate(p.pay_date)} · {p.mode} {p.ref}</span><span className="tabular-nums">{amt(p.amount)}</span></li>)}</ul>
        )}
        <p className="mt-3 text-sm">Balance: <b>₹{amt(status?.balance ?? bill.net_payable)}</b> · ITC {bill.itc_eligible ? 'eligible' : 'not claimed'} · <Link href="/purchases" className="link">Record payment</Link></p>
      </Card>
    </>
  );
}
