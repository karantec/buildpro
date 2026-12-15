import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Badge, Card, Empty, PageHeader } from '@/components/ui';
import { find } from '@/lib/db';
import { getCompany } from '@/lib/queries';
import { compareQuotes, quoteTotals } from '@/lib/quotes';
import { amt, fmtDate } from '@/lib/utils';

export const metadata = { title: 'Quotations' };

export default async function QuotationsPage() {
  const [all, company] = await Promise.all([find<any>('quotations'), getCompany()]);
  const groups = new Map<string, any[]>();
  for (const q of all.sort((a, b) => b.id - a.id)) groups.set(q.work_name, [...(groups.get(q.work_name) ?? []), q]);

  return (
    <>
      <PageHeader title="Quotations" subtitle="Collect quotations for every work, compare agencies and rates, and see GST per agency."
        actions={<Link href="/quotations/new" className="btn-primary"><Plus className="h-4 w-4" /> New quotation</Link>} />
      {groups.size === 0 ? <Card><Empty>No quotations yet. <Link href="/quotations/new" className="link">Add the first one</Link>.</Empty></Card> : [...groups].map(([work, qs]) => {
        const cmp = compareQuotes(qs);
        const tot = qs.map((q) => quoteTotals(q, company.state_code));
        const best = Math.min(...tot.map((t) => t.total));
        const avgTotal = tot.reduce((s, t) => s + t.total, 0) / tot.length;
        return (
          <Card key={work} title={work} className="mb-6" pad={false} actions={<span className="text-xs text-slate-400">{qs.length} quotation{qs.length > 1 ? 's' : ''}</span>}>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Material (rate ex-GST)</th>
                    {qs.map((q) => (
                      <th key={q.id} className="num min-w-36">
                        <Link href={`/quotations/${q.id}`} className="hover:underline">{q.agency_name}</Link>
                        <div className="text-[11px] font-normal normal-case text-slate-400">{q.quote_name} · {fmtDate(q.quote_date)}</div>
                      </th>
                    ))}
                    <th className="num">Average rate</th>
                  </tr>
                </thead>
                <tbody>
                  {cmp.map((m) => (
                    <tr key={m.name}>
                      <td className="font-medium">{m.name}<span className="ml-1 text-xs text-slate-400">/{m.unit}</span></td>
                      {m.rates.map((r, i) => (
                        <td key={i} className={`num ${r != null && r === m.min && qs.length > 1 ? 'bg-emerald-50 font-semibold text-emerald-700' : ''}`}>{r != null ? amt(r) : <span className="text-slate-300">–</span>}</td>
                      ))}
                      <td className="num font-semibold">{amt(m.avg)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr><td>Taxable value</td>{tot.map((t, i) => <td key={i} className="num">{amt(t.taxable)}</td>)}<td className="num">{amt(tot.reduce((s, t) => s + t.taxable, 0) / tot.length)}</td></tr>
                  <tr><td>GST</td>{tot.map((t, i) => <td key={i} className="num">{amt(t.gst)}<div className="text-[11px] font-normal text-slate-400">{qs[i].gst_rate}% {t.intra ? 'CGST+SGST' : 'IGST'}</div></td>)}<td className="num">{amt(tot.reduce((s, t) => s + t.gst, 0) / tot.length)}</td></tr>
                  <tr><td>Total incl. GST</td>{tot.map((t, i) => <td key={i} className={`num ${qs.length > 1 && t.total === best ? 'text-emerald-700' : ''}`}>{amt(t.total)}</td>)}<td className="num">{amt(avgTotal)}</td></tr>
                  <tr><td>Status</td>{qs.map((q) => <td key={q.id} className="num"><Badge tone={q.status === 'Accepted' ? 'green' : q.status === 'Rejected' ? 'red' : 'slate'}>{q.status}</Badge></td>)}<td /></tr>
                </tfoot>
              </table>
            </div>
          </Card>
        );
      })}
    </>
  );
}
