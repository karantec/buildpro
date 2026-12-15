import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { GroupedBars } from '@/components/charts';
import { COLORS } from '@/lib/colors';
import { Card, Empty, FilterBar, PageHeader, SelectField, StatCard, StatusBadge } from '@/components/ui';
import { dashboardData, type AgeBuckets } from '@/lib/queries';
import { amt, fmtDate, fyLabel, fyOptions, inr, inrShort, monthLabel, qtyFmt, resolvePeriod } from '@/lib/utils';

export const metadata = { title: 'Dashboard' };

function Ageing({ title, a, href }: { title: string; a: AgeBuckets; href: string }) {
  const rows: [string, number][] = [['Not yet due', a.current], ['1–30 days', a.d30], ['31–60 days', a.d60], ['61–90 days', a.d90], ['90+ days', a.d90p]];
  return (
    <Card title={title} actions={<Link href={href} className="link text-xs">Details →</Link>}>
      <div className="mb-3 break-words text-xl font-bold tabular-nums">{inr(a.total)}</div>
      <ul className="space-y-1.5 text-sm">
        {rows.map(([l, v], i) => (
          <li key={l} className="flex justify-between gap-3">
            <span className={i >= 3 && v > 0 ? 'text-red-600' : 'text-slate-500'}>{l}</span>
            <span className="break-all text-right tabular-nums font-medium">{inr(v)}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  const sp = await searchParams;
  const period = resolvePeriod(sp);
  const d = await dashboardData(period.from, period.to);
  const fy = Number(period.fy);
  const siteData = d.sites
    .filter((s) => s.income > 0 || s.actual > 0)
    .slice(0, 8)
    .map((s) => ({ name: s.code, Billed: Math.round(s.income), Cost: Math.round(s.actual) }));

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Financial year ${fyLabel(fy)} · amounts exclude GST unless stated`} />
      <FilterBar reset="/">
        <SelectField label="Financial year" name="fy" options={fyOptions()} defaultValue={period.fy} />
      </FilterBar>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Active sites" value={String(d.activeProjects)} sub={`${d.sites.length} projects total`} />
        <StatCard label="Billed (FY)" value={inrShort(d.totals.income)} sub="Work value, ex-GST" />
        <StatCard label="Received (FY)" value={inrShort(d.totals.received)} sub="Incl. advances" />
        <StatCard label="Receivable" value={inrShort(d.receivables.total)} sub="Outstanding from clients" tone={d.receivables.total > 0 ? 'warn' : undefined} />
        <StatCard label="Payable" value={inrShort(d.payables.total)} sub="Owed to vendors" tone={d.payables.total > 0 ? 'warn' : undefined} />
        <StatCard
          label="Profit (FY)" value={inrShort(d.totals.profit)}
          sub={d.totals.income > 0 ? `${((d.totals.profit / d.totals.income) * 100).toFixed(1)}% margin` : 'Billed less cost'}
          tone={d.totals.profit < 0 ? 'bad' : d.totals.profit > 0 ? 'good' : undefined}
        />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Billed vs cost by site">
          <GroupedBars data={siteData} xKey="name" series={[{ key: 'Billed', name: 'Billed', color: COLORS.billed }, { key: 'Cost', name: 'Actual cost', color: COLORS.cost }]} />
        </Card>
        <Card title="Monthly billing, receipts and spend">
          <GroupedBars
            data={d.series.map((m) => ({ name: monthLabel(m.month).slice(0, 3), Billed: Math.round(m.billed), Received: Math.round(m.received), Spend: Math.round(m.spend) }))}
            xKey="name"
            series={[{ key: 'Billed', name: 'Billed', color: COLORS.billed }, { key: 'Received', name: 'Received', color: COLORS.received }, { key: 'Spend', name: 'Spend', color: COLORS.cost }]}
          />
        </Card>
      </div>

      <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <Ageing title="Client receivables" a={d.receivables} href="/reports/receivables" />
        <Ageing title="Vendor payables" a={d.payables} href="/reports/payables" />

        <Card title="Overdue" pad={false}>
          {d.overdueInvoices.length + d.overdueBills.length === 0 ? (
            <Empty>Nothing overdue. 🎉</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {d.overdueInvoices.map((i) => (
                <li key={`i${i.id}`} className="px-5 py-2.5">
                  <Link href={`/billing/${i.id}`} className="font-medium hover:underline">{i.inv_no}</Link>
                  <div className="flex justify-between text-xs text-slate-500"><span>{i.client_name} · due {fmtDate(i.due_date)}</span><span className="font-medium text-red-600">{amt(i.balance)}</span></div>
                </li>
              ))}
              {d.overdueBills.map((b) => (
                <li key={`b${b.id}`} className="px-5 py-2.5">
                  <Link href={`/purchases/${b.id}`} className="font-medium hover:underline">{b.vendor_name} · {b.bill_no}</Link>
                  <div className="flex justify-between text-xs text-slate-500"><span>to pay · due {fmtDate(b.due_date)}</span><span className="font-medium text-red-600">{amt(b.balance)}</span></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Low stock (central store)" pad={false}>
          {d.low.length === 0 ? (
            <Empty>All materials above minimum level.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {d.low.map((m) => (
                <li key={m.id} className="flex items-center justify-between px-5 py-2.5">
                  <span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" />{m.name}</span>
                  <span className="tabular-nums text-xs text-slate-500"><b className="text-red-600">{qtyFmt(m.qty)}</b> / {qtyFmt(m.min_stock)} {m.unit}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Site-wise profitability" className="mt-6" pad={false}
        actions={<Link href="/reports/site-pnl" className="link text-xs">Full report →</Link>}>
        {d.sites.length === 0 ? (
          <Empty>No projects yet. <Link href="/projects/new" className="link">Create your first project</Link>.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Project</th><th>Status</th><th className="num">Billed</th><th className="num">Actual cost</th><th className="num">Profit</th><th className="num">Margin</th></tr></thead>
              <tbody>
                {d.sites.map((s) => (
                  <tr key={s.id}>
                    <td><Link href={`/projects/${s.id}`} className="font-medium hover:underline">{s.name}</Link><div className="text-xs text-slate-400">{s.code}</div></td>
                    <td><StatusBadge status={s.status} /></td>
                    <td className="num">{amt(s.income)}</td>
                    <td className="num">{amt(s.actual)}</td>
                    <td className={`num font-semibold ${s.profit < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{amt(s.profit)}</td>
                    <td className="num">{s.income > 0 ? s.margin.toFixed(1) + '%' : '—'}</td>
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
