import Link from 'next/link';
import { Download } from 'lucide-react';
import { PrintButton } from '@/components/forms';
import { Card, Empty, FilterBar, PageHeader, SelectField, StatusBadge } from '@/components/ui';
import { siteFinancials, sumFin } from '@/lib/queries';
import { amt, fmtDate, fyLabel, fyOptions, resolvePeriod } from '@/lib/utils';

export const metadata = { title: 'Site P&L' };

export default async function SitePnl({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  const sp = await searchParams;
  const period = resolvePeriod(sp);
  const rows = await siteFinancials({ from: period.from, to: period.to });
  const t = sumFin(rows);
  return (
    <>
      <PageHeader title="Site-wise Profit & Loss" subtitle={`${fmtDate(period.from)} – ${fmtDate(period.to)} (FY ${fyLabel(Number(period.fy))}). Income = work billed ex-GST; costs exclude recoverable GST.`}
        actions={<><a href={`/api/export/site-pnl?fy=${period.fy}`} className="btn-ghost"><Download className="h-4 w-4" /> CSV</a><a href={`/api/pdf/report/site-pnl?fy=${period.fy}`} className="btn-primary"><Download className="h-4 w-4" /> PDF</a><PrintButton /></>} />
      <FilterBar reset="/reports/site-pnl"><SelectField label="Financial year" name="fy" options={fyOptions()} defaultValue={period.fy} /></FilterBar>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No projects.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Project</th><th>Status</th><th className="num">Income</th><th className="num">Material</th><th className="num">Labour</th><th className="num">Equipment</th><th className="num">Subcontract</th><th className="num">Other</th><th className="num">Total cost</th><th className="num">Profit</th><th className="num">Margin</th><th className="num">Budget</th><th className="num">Variance</th></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td><Link href={`/projects/${s.id}`} className="font-medium hover:underline">{s.name}</Link><div className="text-xs text-slate-400">{s.code}</div></td>
                    <td><StatusBadge status={s.status} /></td>
                    <td className="num">{amt(s.income)}</td><td className="num">{amt(s.material_cost)}</td><td className="num">{amt(s.labour_cost)}</td><td className="num">{amt(s.equipment_cost)}</td><td className="num">{amt(s.subcontract_cost)}</td><td className="num">{amt(s.other_cost)}</td>
                    <td className="num font-medium">{amt(s.actual)}</td>
                    <td className={`num font-semibold ${s.profit < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{amt(s.profit)}</td>
                    <td className="num">{s.income > 0 ? s.margin.toFixed(1) + '%' : '—'}</td>
                    <td className="num">{amt(s.budget)}</td><td className={`num ${s.variance < 0 ? 'text-red-600' : ''}`}>{amt(s.variance)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={2}>Total</td><td className="num">{amt(t.income)}</td><td className="num" colSpan={5} /><td className="num">{amt(t.actual)}</td><td className="num">{amt(t.profit)}</td><td className="num">{t.income > 0 ? ((t.profit / t.income) * 100).toFixed(1) + '%' : '—'}</td><td className="num">{amt(t.budget)}</td><td /></tr></tfoot>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-slate-500">Material cost is stock received at each site (incl. issued from store). Budget = BOQ material + labour estimate + other budget, for the whole project; variance compares it to cost in this period.</p>
    </>
  );
}
