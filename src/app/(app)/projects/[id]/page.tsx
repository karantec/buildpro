import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Boxes, ClipboardList, HardHat, Pencil, Receipt, ShoppingCart, Wallet } from 'lucide-react';
import { Card, Empty, PageHeader, ProgressBar, StatCard, StatusBadge } from '@/components/ui';
import { byId, find } from '@/lib/db';
import { clientLedger, listInvoices, materialList, siteFinancials, stockBalances } from '@/lib/queries';
import { amt, fmtDate, inr, qtyFmt } from '@/lib/utils';

export default async function ProjectOverview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const pid = Number(id);
  const p0 = await byId<any>('projects', pid);
  if (!p0) notFound();
  const client = p0.client_id ? await byId<any>('clients', p0.client_id) : null;
  const project = { ...p0, client_name: client?.name ?? p0.client_name ?? null };
  const f = (await siteFinancials({ projectId: pid }))[0];
  const ledger = await clientLedger(pid);
  const invoices = (await listInvoices({ projectId: pid })).slice(0, 5);
  const mats = new Map((await materialList()).map((m) => [m.id, m]));
  const siteStock = (await stockBalances()).filter((b) => b.project_id === pid && b.qty > 0);
  const recentExp = (await find<any>('expenses', { project_id: pid })).sort((x, y) => y.exp_date.localeCompare(x.exp_date) || y.id - x.id).slice(0, 5);

  const cats = [
    { name: 'Material', budget: f.boq_material, actual: f.material_cost },
    { name: 'Labour', budget: f.boq_labour, actual: f.labour_cost },
    { name: 'Subcontract, equipment & overheads', budget: f.other_budget, actual: f.subcontract_cost + f.other_cost },
  ];
  const q = `?project=${pid}`;

  return (
    <>
      <PageHeader
        title={project.name}
        subtitle={`${project.code} · ${project.client_name ?? 'No client'}${project.location ? ' · ' + project.location : ''}`}
        actions={
          <>
            <StatusBadge status={project.status} />
            <a href={`/api/pdf/project-bills/${pid}`} className="btn-ghost">Total bill PDF</a>
            <Link href={`/projects/${pid}/edit`} className="btn-ghost"><Pencil className="h-4 w-4" /> Edit</Link>
            <Link href={`/billing/new?project=${pid}`} className="btn-primary"><Receipt className="h-4 w-4" /> New RA bill</Link>
          </>
        }
      />

      <div className="mb-6 flex flex-wrap gap-2 text-sm">
        {[
          { href: `/projects/${pid}/boq`, label: 'BOQ & estimate', icon: ClipboardList },
          { href: `/inventory${q}`, label: 'Material stock', icon: Boxes },
          { href: `/labour${q}`, label: 'Labour', icon: HardHat },
          { href: `/billing${q}`, label: 'Client bills', icon: Receipt },
          { href: `/purchases${q}`, label: 'Vendor bills', icon: ShoppingCart },
          { href: `/expenses${q}`, label: 'Expenses', icon: Wallet },
          { href: `/expenses/equipment${q}`, label: 'JCB / equipment', icon: Wallet },
          { href: `/documents${q}`, label: 'Challans & GST bills', icon: Receipt },
        ].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 font-medium text-slate-700 ring-1 ring-slate-200 hover:bg-amber-50 hover:ring-amber-300">
            <Icon className="h-4 w-4 text-amber-600" /> {label}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Contract value" value={inr(project.contract_value || f.boq_client_value)} sub={`BOQ estimate cost ${inr(f.boq_material + f.boq_labour)}`} />
        <StatCard label="Billed (ex-GST)" value={inr(ledger.gross)} sub={`${ledger.n} bill${ledger.n === 1 ? '' : 's'} raised`} />
        <StatCard label="Outstanding" value={inr(ledger.outstanding)} sub={`Received ${inr(ledger.received)}`} tone={ledger.outstanding > 0 ? 'warn' : undefined} />
        <StatCard label="Profit to date" value={inr(f.profit)} sub={f.income > 0 ? `${f.margin.toFixed(1)}% on billed` : 'Billed less actual cost'} tone={f.profit < 0 ? 'bad' : f.profit > 0 ? 'good' : undefined} />
        <StatCard label="Advance balance" value={inr(ledger.advance_balance)} sub={`Advance received ${inr(ledger.advance)}`} />
        <StatCard label="Retention held" value={inr(ledger.retention_held)} sub="Releasable on completion" />
        <StatCard label="Actual cost" value={inr(f.actual)} sub={`Budget ${inr(f.budget)}`} tone={f.budget > 0 && f.actual > f.budget ? 'bad' : undefined} />
        <StatCard label="Budget variance" value={inr(f.variance)} sub={f.variance >= 0 ? 'Under budget' : 'Over budget'} tone={f.budget === 0 ? undefined : f.variance < 0 ? 'bad' : 'good'} />
      </div>

      <Card title="Budget vs actual" className="mt-6" pad={false}>
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead><tr><th>Cost head</th><th className="num">Budget</th><th className="num">Actual</th><th className="num">Variance</th><th className="w-48">Used</th></tr></thead>
            <tbody>
              {cats.map((c) => {
                const pct = c.budget > 0 ? (c.actual / c.budget) * 100 : 0;
                return (
                  <tr key={c.name}>
                    <td className="font-medium">{c.name}</td>
                    <td className="num">{amt(c.budget)}</td>
                    <td className="num">{amt(c.actual)}</td>
                    <td className={`num ${c.budget - c.actual < 0 ? 'font-semibold text-red-600' : ''}`}>{amt(c.budget - c.actual)}</td>
                    <td>{c.budget > 0 ? <div className="flex items-center gap-2"><ProgressBar pct={pct} over={pct > 100} /><span className="w-10 text-xs tabular-nums text-slate-500">{pct.toFixed(0)}%</span></div> : <span className="text-xs text-slate-400">no budget set</span>}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot><tr><td>Total</td><td className="num">{amt(f.budget)}</td><td className="num">{amt(f.actual)}</td><td className={`num ${f.variance < 0 ? 'text-red-600' : ''}`}>{amt(f.variance)}</td><td /></tr></tfoot>
          </table>
        </div>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Recent client bills" pad={false} actions={<Link href={`/billing${q}`} className="link text-xs">All →</Link>}>
          {invoices.length === 0 ? <Empty>No bills raised yet.</Empty> : (
            <table className="tbl">
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id}>
                    <td><Link href={`/billing/${i.id}`} className="font-medium hover:underline">{i.inv_no}</Link><div className="text-xs text-slate-400">RA-{i.ra_no} · {fmtDate(i.inv_date)}</div></td>
                    <td className="num">{amt(i.invoice_total)}</td>
                    <td><StatusBadge status={i.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Stock at this site" pad={false} actions={<Link href={`/inventory${q}`} className="link text-xs">Inventory →</Link>}>
          {siteStock.length === 0 ? <Empty>No material issued to this site.</Empty> : (
            <table className="tbl">
              <tbody>
                {siteStock.map((s) => (
                  <tr key={s.material_id}>
                    <td className="font-medium">{mats.get(s.material_id)?.name}</td>
                    <td className="num">{qtyFmt(s.qty)} {mats.get(s.material_id)?.unit}</td>
                    <td className="num text-slate-500">{inr(s.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
        <Card title="Recent expenses" pad={false} className="lg:col-span-2" actions={<Link href={`/expenses${q}`} className="link text-xs">All →</Link>}>
          {recentExp.length === 0 ? <Empty>No site expenses recorded.</Empty> : (
            <table className="tbl">
              <tbody>
                {recentExp.map((e) => (
                  <tr key={e.id}><td className="whitespace-nowrap">{fmtDate(e.exp_date)}</td><td>{e.category}</td><td>{e.description}</td><td className="num">{amt(e.total)}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
