import Link from 'next/link';
import { ActionForm, DeleteButton } from '@/components/forms';
import { WorkerWageFields } from '@/components/WorkerWage';
import LabourTabs from '@/components/LabourTabs';
import { Badge, Card, Empty, Field, PageHeader, SelectField } from '@/components/ui';
import { deleteWorker, saveWorker } from '@/lib/actions/masters';
import { workerBalances } from '@/lib/queries';
import { amt, fmtDate } from '@/lib/utils';

export const metadata = { title: 'Workers' };
const TRADES = ['Mason', 'Helper', 'Carpenter', 'Bar Bender', 'Electrician', 'Plumber', 'Painter', 'Supervisor', 'Operator', 'Other'];

export default async function WorkersPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const rows = await workerBalances('9999-12-31');
  const editing = edit ? rows.find((r) => r.id === Number(edit)) : undefined;
  return (
    <>
      <PageHeader title="Workers" subtitle="Your labour roll with daily wage and overtime rate." />
      <LabourTabs active="workers" />
      <Card title={editing ? `Edit ${editing.name}` : 'Add worker'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveWorker} resetOnSuccess={!editing} submitLabel={editing ? 'Save changes' : 'Add worker'}
          footer={editing ? <Link href="/labour/workers" className="btn-ghost">Cancel</Link> : undefined}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Name" name="name" required defaultValue={editing?.name} className="lg:col-span-2" />
            <SelectField label="Trade" name="trade" options={TRADES.map((t) => ({ value: t, label: t }))} defaultValue={editing?.trade ?? 'Helper'} />
            <WorkerWageFields key={editing?.id ?? 'new'} daily={editing?.daily_wage} half={editing?.half_day_wage} />
            <Field label="OT rate / hour (₹)" name="ot_rate" type="number" min={0} defaultValue={editing?.ot_rate ?? 0} />
            <Field label="Phone" name="phone" defaultValue={editing?.phone} />
            <Field label="Joined on" name="joined_on" type="date" defaultValue={editing?.joined_on} />
            {editing && (
              <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-600">
                <input type="checkbox" name="active" defaultChecked={!!editing.active} className="h-4 w-4 rounded border-slate-300" /> Active
              </label>
            )}
          </div>
        </ActionForm>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No workers yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Name</th><th>Trade</th><th className="num">Full day</th><th className="num">Half day</th><th className="num">OT / hr</th><th>Joined</th><th className="num">Wages due</th><th className="num">Advance balance</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((w) => (
                  <tr key={w.id}>
                    <td className="font-medium">{w.name}<div className="text-xs text-slate-400">{w.phone}</div></td>
                    <td>{w.trade}</td><td className="num">{amt(w.daily_wage)}</td><td className="num">{amt(w.half_day_wage)}</td><td className="num">{amt(w.ot_rate)}</td>
                    <td>{fmtDate(w.joined_on)}</td>
                    <td className="num">{amt(w.due)}</td><td className="num">{amt(w.advance_balance)}</td>
                    <td>{w.active ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/labour/workers?edit=${w.id}`} className="link mr-3 text-xs">Edit</Link>
                      <DeleteButton action={deleteWorker} id={w.id} message={`Delete ${w.name}?`} />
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
