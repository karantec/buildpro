import Link from 'next/link';
import { ActionForm } from '@/components/forms';
import LabourTabs from '@/components/LabourTabs';
import { Card, Empty, Field, FilterBar, PageHeader, SelectField } from '@/components/ui';
import { saveAttendance } from '@/lib/actions/labour';
import { find } from '@/lib/db';
import { projectOptions } from '@/lib/queries';
import { amt, monthRange, today } from '@/lib/utils';

export const metadata = { title: 'Labour & Wages' };

export default async function LabourPage({ searchParams }: { searchParams: Promise<{ date?: string; project?: string }> }) {
  const sp = await searchParams;
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today();
  const projects = await projectOptions(true);
  const projectId = Number(sp.project) || projects[0]?.id || 0;
  const workers = (await find<any>('workers', { active: 1 })).sort((x, y) => (x.trade ?? '').localeCompare(y.trade ?? '') || x.name.localeCompare(y.name));
  const existing = new Map((await find<any>('attendance', { att_date: date })).map((a) => [a.worker_id, a]));
  const ym = date.slice(0, 7);
  const { from, to } = monthRange(ym);
  const monthAtt = (await find<any>('attendance')).filter((a) => a.att_date >= from && a.att_date <= to);
  const allProjects = await find<any>('projects');
  const byProj = new Map<number, any>();
  for (const a of monthAtt) {
    const e = byProj.get(a.project_id) ?? { workerSet: new Set<number>(), man_days: 0, ot: 0, wages: 0 };
    e.workerSet.add(a.worker_id); e.man_days += a.status === 'P' ? 1 : a.status === 'H' ? 0.5 : 0; e.ot += a.ot_hours ?? 0; e.wages += a.wage ?? 0;
    byProj.set(a.project_id, e);
  }
  const summary = [...byProj].map(([pid, e]) => {
    const pr = allProjects.find((x) => x.id === pid);
    return { code: pr?.code, name: pr?.name, workers: e.workerSet.size, man_days: e.man_days, ot: e.ot, wages: e.wages };
  }).sort((x, y) => y.wages - x.wages);

  return (
    <>
      <PageHeader title="Labour & Wages" subtitle="Daily attendance by site. Wages accrue automatically from attendance." />
      <LabourTabs active="attendance" />
      <FilterBar reset="/labour">
        <Field label="Date" name="date" type="date" defaultValue={date} />
        <SelectField label="Site" name="project" options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} defaultValue={projectId} />
      </FilterBar>

      <Card title={`Attendance for ${date}`} className="mb-6" pad={false}>
        {projects.length === 0 ? <Empty>Create an active project first.</Empty> : workers.length === 0 ? (
          <Empty>No workers yet. <Link href="/labour/workers" className="link">Add workers</Link>.</Empty>
        ) : (
          <ActionForm key={`${date}-${projectId}`} action={saveAttendance} submitLabel="Save attendance" className="p-5">
            <input type="hidden" name="att_date" value={date} />
            <input type="hidden" name="project_id" value={projectId} />
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th>Worker</th><th>Trade</th><th className="num">Daily wage</th><th>Status</th><th className="w-28">OT hours</th><th className="num">Wage today</th></tr></thead>
                <tbody>
                  {workers.map((w) => {
                    const a = existing.get(w.id);
                    const elsewhere = a && a.project_id !== projectId;
                    return (
                      <tr key={w.id}>
                        <td className="font-medium">{w.name}{elsewhere && <div className="text-xs text-amber-600">marked on another site – saving moves them here</div>}</td>
                        <td>{w.trade}</td>
                        <td className="num">{amt(w.daily_wage)}</td>
                        <td>
                          <select name={`status_${w.id}`} defaultValue={a?.status ?? ''} className="input w-36">
                            <option value="">Not marked</option><option value="P">Present</option><option value="H">Half day</option><option value="A">Absent</option>
                          </select>
                        </td>
                        <td><input name={`ot_${w.id}`} type="number" min={0} step="0.5" defaultValue={a?.ot_hours || ''} className="input" placeholder="0" /></td>
                        <td className="num">{a ? amt(a.wage) : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </ActionForm>
        )}
      </Card>

      <Card title={`Site-wise labour cost · ${ym}`} pad={false}>
        {summary.length === 0 ? <Empty>No attendance this month.</Empty> : (
          <table className="tbl">
            <thead><tr><th>Site</th><th className="num">Workers</th><th className="num">Man-days</th><th className="num">OT hrs</th><th className="num">Wages</th></tr></thead>
            <tbody>
              {summary.map((s) => (
                <tr key={s.code}><td className="font-medium">{s.name}<span className="ml-2 text-xs text-slate-400">{s.code}</span></td><td className="num">{s.workers}</td><td className="num">{s.man_days}</td><td className="num">{s.ot}</td><td className="num font-semibold">{amt(s.wages)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
