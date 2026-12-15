import Link from 'next/link';
import { Download } from 'lucide-react';
import { ActionForm, DeleteButton } from '@/components/forms';
import { EquipmentFields } from '@/components/EquipmentFields';
import { Badge, Card, Empty, Field, FilterBar, PageHeader, SelectField, StatCard } from '@/components/ui';
import { deleteEquipment, saveEquipment, stopEquipment } from '@/lib/actions/equipment';
import { find } from '@/lib/db';
import { projectOptions, vendorOptions } from '@/lib/queries';
import { amt, calcEquipment, fmtDateTime, fmtHours, inr, nowLocal } from '@/lib/utils';

export const metadata = { title: 'Equipment hire (JCB etc.)' };

export default async function EquipmentPage({ searchParams }: { searchParams: Promise<{ project?: string; edit?: string }> }) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const [projects, vendors] = await Promise.all([projectOptions(), vendorOptions()]);
  const pmap = new Map(projects.map((p) => [p.id, p.code]));
  const vmap = new Map(vendors.map((v) => [v.id, v.name]));
  const now = nowLocal();
  const rows = (await find<any>('equipment_logs', projectId ? { project_id: projectId } : {})).sort((a, b) => b.start_at.localeCompare(a.start_at) || b.id - a.id).map((e) => {
    // A running machine shows the bill accrued so far.
    const c = e.end_at ? { hours: 0, qty: e.qty, amount: e.amount, gst: e.gst_amount, total: e.total } : calcEquipment(e.start_at, now, e.rate_basis, e.rate, e.idle_hours ?? 0, e.gst_rate ?? 0);
    const hours = e.end_at ? Math.max(0, (Date.parse(e.end_at + ':00Z') - Date.parse(e.start_at + ':00Z')) / 3600000 - (e.idle_hours ?? 0)) : c.hours;
    return { ...e, site: pmap.get(e.project_id), vendor: e.vendor_id ? vmap.get(e.vendor_id) : null, c, hours };
  });
  const editing = sp.edit ? rows.find((r) => r.id === Number(sp.edit)) : undefined;
  const totalAmt = rows.reduce((s, r) => s + r.c.amount, 0);
  const totalAll = rows.reduce((s, r) => s + r.c.total, 0);
  const running = rows.filter((r) => !r.end_at).length;
  const bySite = new Map<string, number>();
  for (const r of rows) bySite.set(r.site ?? '—', (bySite.get(r.site ?? '—') ?? 0) + r.c.total);

  return (
    <>
      <PageHeader title="Equipment hire — JCB & machines" subtitle="Log start and end time per site; the bill is calculated automatically and counted in site expenses."
        actions={<Link href="/expenses" className="btn-ghost">Back to expenses</Link>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Hire cost (ex-GST)" value={inr(totalAmt)} sub={`${rows.length} entries`} />
        <StatCard label="Total with GST" value={inr(totalAll)} />
        <StatCard label="Running now" value={String(running)} tone={running ? 'warn' : undefined} />
        {[...bySite].sort((a, b) => b[1] - a[1])[0] && <StatCard label="Top site" value={[...bySite].sort((a, b) => b[1] - a[1])[0][0]} sub={inr([...bySite].sort((a, b) => b[1] - a[1])[0][1])} />}
      </div>

      <Card title={editing ? 'Edit hire entry' : 'Log machine hire'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveEquipment} resetOnSuccess={!editing} submitLabel={editing ? 'Save entry' : 'Save hire entry'}
          footer={editing ? <Link href="/expenses/equipment" className="btn-ghost">Cancel</Link> : undefined}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SelectField label="Site" name="project_id" required placeholder="— Select —" defaultValue={editing?.project_id ?? projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
            <SelectField label="Owner / vendor" name="vendor_id" placeholder="— Optional —" defaultValue={editing?.vendor_id ?? ''} options={vendors.map((v) => ({ value: v.id, label: v.name }))} />
            <Field label="Registration no." name="reg_no" defaultValue={editing?.reg_no} />
            <Field label="Operator" name="operator" defaultValue={editing?.operator} />
            <EquipmentFields init={editing} nowStr={now} />
            <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600"><input type="checkbox" name="itc_eligible" defaultChecked={!!editing?.itc_eligible} className="h-4 w-4 rounded border-slate-300" /> GST input credit eligible</label>
            <Field label="Notes" name="notes" defaultValue={editing?.notes} className="sm:col-span-2" />
          </div>
        </ActionForm>
      </Card>

      <FilterBar reset="/expenses/equipment">
        <SelectField label="Site" name="project" placeholder="All sites" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: p.code }))} />
      </FilterBar>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No machine hire logged yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Machine</th><th>Site</th><th>Start</th><th>End</th><th className="num">Worked</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">GST</th><th className="num">Total</th><th /></tr></thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={e.id}>
                    <td className="font-medium">{e.equipment}<div className="text-xs text-slate-400">{[e.reg_no, e.vendor, e.operator].filter(Boolean).join(' · ')}</div></td>
                    <td>{e.site}</td>
                    <td className="whitespace-nowrap">{fmtDateTime(e.start_at)}</td>
                    <td className="whitespace-nowrap">{e.end_at ? fmtDateTime(e.end_at) : <Badge tone="amber">Running</Badge>}</td>
                    <td className="num">{e.rate_basis === 'HOUR' ? fmtHours(e.hours) : `${e.c.qty} d`}</td>
                    <td className="num">{amt(e.rate)}/{e.rate_basis === 'HOUR' ? 'hr' : 'day'}</td>
                    <td className="num">{amt(e.c.amount)}</td><td className="num">{amt(e.c.gst)}</td><td className="num font-semibold">{amt(e.c.total)}</td>
                    <td className="whitespace-nowrap text-right">
                      {!e.end_at && <DeleteButton action={stopEquipment} id={e.id} label="Stop" message="Stop this machine now and calculate the bill?" className="mr-3 text-xs font-semibold" />}
                      {e.end_at && <a href={`/api/pdf/equipment/${e.id}`} className="link mr-3 text-xs"><Download className="mr-1 inline h-3 w-3" />Bill</a>}
                      <Link href={`/expenses/equipment?edit=${e.id}`} className="link mr-3 text-xs">Edit</Link>
                      <DeleteButton action={deleteEquipment} id={e.id} message="Delete this entry?" />
                    </td>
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
