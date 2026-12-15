import Link from 'next/link';
import { PrintButton } from '@/components/forms';
import { Card, Empty, PageHeader, StatusBadge } from '@/components/ui';
import { ageing, listBills } from '@/lib/queries';
import { amt, daysBetween, fmtDate, inr, today } from '@/lib/utils';

export const metadata = { title: 'Payables' };

export default async function Payables() {
  const open = (await listBills()).filter((b) => b.balance > 0.5);
  const a = ageing(open.map((b) => ({ due: b.due_date, ref: b.bill_date, amount: b.balance })));
  const byVendor = new Map<string, typeof open>();
  for (const b of open) byVendor.set(b.vendor_name, [...(byVendor.get(b.vendor_name) ?? []), b]);
  const t = today();
  return (
    <>
      <PageHeader title="Vendor Payables Ageing" subtitle={`As on ${fmtDate(t)} · unallocated on-account payments are not netted here`} actions={<><a href="/api/pdf/report/payables" className="btn-primary">Download PDF</a><PrintButton /></>} />
      <Card className="mb-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-6 text-sm">
          {[['Total', a.total], ['Not due', a.current], ['1–30', a.d30], ['31–60', a.d60], ['61–90', a.d90], ['90+', a.d90p]].map(([l, v]) => (
            <div key={l as string}><div className="label">{l}</div><div className="text-lg font-bold tabular-nums">{inr(v as number)}</div></div>
          ))}
        </div>
      </Card>
      {open.length === 0 ? <Card><Empty>Nothing payable.</Empty></Card> : [...byVendor.entries()].map(([vendor, rows]) => (
        <Card key={vendor} title={`${vendor} · ${inr(rows.reduce((s, r) => s + r.balance, 0))}`} className="mb-4" pad={false}>
          <table className="tbl">
            <thead><tr><th>Bill</th><th>Date</th><th>Due</th><th className="num">Days overdue</th><th className="num">Balance</th><th>Status</th></tr></thead>
            <tbody>{rows.map((b) => {
              const over = daysBetween(b.due_date || b.bill_date, t);
              return <tr key={b.id}><td><Link href={`/purchases/${b.id}`} className="font-medium hover:underline">{b.bill_no}</Link></td><td>{fmtDate(b.bill_date)}</td><td>{fmtDate(b.due_date)}</td><td className={`num ${over > 0 ? 'text-red-600' : ''}`}>{over > 0 ? over : '—'}</td><td className="num font-semibold">{amt(b.balance)}</td><td><StatusBadge status={b.status} /></td></tr>;
            })}</tbody>
          </table>
        </Card>
      ))}
    </>
  );
}
