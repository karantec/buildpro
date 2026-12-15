import Link from 'next/link';
import { PrintButton } from '@/components/forms';
import { Card, Empty, PageHeader, StatusBadge } from '@/components/ui';
import { ageing, listInvoices } from '@/lib/queries';
import { amt, daysBetween, fmtDate, inr, today } from '@/lib/utils';

export const metadata = { title: 'Receivables' };

export default async function Receivables() {
  const open = (await listInvoices()).filter((i) => i.balance > 0.5);
  const a = ageing(open.map((i) => ({ due: i.due_date, ref: i.inv_date, amount: i.balance })));
  const byClient = new Map<string, typeof open>();
  for (const i of open) byClient.set(i.client_name, [...(byClient.get(i.client_name) ?? []), i]);
  const t = today();
  return (
    <>
      <PageHeader title="Client Receivables Ageing" subtitle={`As on ${fmtDate(t)} · ageing counted from due date (invoice date if none set)`} actions={<><a href="/api/pdf/report/receivables" className="btn-primary">Download PDF</a><PrintButton /></>} />
      <Card className="mb-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-6 text-sm">
          {[['Total', a.total], ['Not due', a.current], ['1–30', a.d30], ['31–60', a.d60], ['61–90', a.d90], ['90+', a.d90p]].map(([l, v]) => (
            <div key={l as string}><div className="label">{l}</div><div className="text-lg font-bold tabular-nums">{inr(v as number)}</div></div>
          ))}
        </div>
      </Card>
      {open.length === 0 ? <Card><Empty>No outstanding invoices.</Empty></Card> : [...byClient.entries()].map(([client, rows]) => (
        <Card key={client} title={`${client} · ${inr(rows.reduce((s, r) => s + r.balance, 0))}`} className="mb-4" pad={false}>
          <table className="tbl">
            <thead><tr><th>Invoice</th><th>Project</th><th>Date</th><th>Due</th><th className="num">Days overdue</th><th className="num">Balance</th><th>Status</th></tr></thead>
            <tbody>{rows.map((i) => {
              const over = daysBetween(i.due_date || i.inv_date, t);
              return <tr key={i.id}><td><Link href={`/billing/${i.id}`} className="font-medium hover:underline">{i.inv_no}</Link></td><td>{i.project_name}</td><td>{fmtDate(i.inv_date)}</td><td>{fmtDate(i.due_date)}</td><td className={`num ${over > 0 ? 'text-red-600' : ''}`}>{over > 0 ? over : '—'}</td><td className="num font-semibold">{amt(i.balance)}</td><td><StatusBadge status={i.status} /></td></tr>;
            })}</tbody>
          </table>
        </Card>
      ))}
    </>
  );
}
