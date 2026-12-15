import Link from 'next/link';
import { Plus } from 'lucide-react';
import { Card, Empty, PageHeader, Pill, ProgressBar, StatusBadge } from '@/components/ui';
import { siteFinancials } from '@/lib/queries';
import { amt } from '@/lib/utils';

export const metadata = { title: 'Projects' };
const FILTERS = ['All', 'Active', 'Planning', 'On Hold', 'Completed'];

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = 'All' } = await searchParams;
  const rows = (await siteFinancials()).filter((p) => status === 'All' || p.status === status);
  return (
    <>
      <PageHeader
        title="Projects & Sites"
        subtitle="Each project keeps its own BOQ, stock, labour, bills and profit."
        actions={<Link href="/projects/new" className="btn-primary"><Plus className="h-4 w-4" /> New project</Link>}
      />
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Pill key={f} href={f === 'All' ? '/projects' : `/projects?status=${encodeURIComponent(f)}`} active={status === f}>{f}</Pill>
        ))}
      </div>
      {rows.length === 0 ? (
        <Card><Empty>No projects here yet. <Link href="/projects/new" className="link">Create a project</Link> to get started.</Empty></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((p) => {
            const pct = p.budget > 0 ? (p.actual / p.budget) * 100 : 0;
            return (
              <Link key={p.id} href={`/projects/${p.id}`} className="card block p-5 transition hover:border-amber-300 hover:shadow-md">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-400">{p.code}</div>
                    <h3 className="truncate text-base font-bold text-slate-900">{p.name}</h3>
                    <div className="truncate text-sm text-slate-500">{p.client_name ?? 'No client'}</div>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                  <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">Contract</dt><dd className="font-semibold tabular-nums">{amt(p.contract_value || p.boq_client_value)}</dd></div>
                  <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">Billed</dt><dd className="font-semibold tabular-nums">{amt(p.income)}</dd></div>
                  <div><dt className="text-[11px] uppercase tracking-wide text-slate-400">Profit</dt><dd className={`font-semibold tabular-nums ${p.profit < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{amt(p.profit)}</dd></div>
                </dl>
                <div className="mt-4">
                  <div className="mb-1 flex justify-between text-xs text-slate-500"><span>Budget used</span><span>{p.budget > 0 ? pct.toFixed(0) + '%' : 'no budget'}</span></div>
                  <ProgressBar pct={pct} over={pct > 100} />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
