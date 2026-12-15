import { ActionForm, DeleteButton } from '@/components/forms';
import LabourTabs from '@/components/LabourTabs';
import { Card, Empty, Field, FilterBar, PageHeader, SelectField, StatCard } from '@/components/ui';
import { addAdvance, deleteAdvance, deleteWagePayment, settleWages } from '@/lib/actions/labour';
import { find } from '@/lib/db';
import { projectOptions, workerBalances } from '@/lib/queries';
import { PAYMENT_MODES, amt, fmtDate, inr, today } from '@/lib/utils';

export const metadata = { title: 'Wages & Advances' };

export default async function WagesPage({ searchParams }: { searchParams: Promise<{ upto?: string }> }) {
  const sp = await searchParams;
  const upto = sp.upto && /^\d{4}-\d{2}-\d{2}$/.test(sp.upto) ? sp.upto : today();
  const balances = await workerBalances(upto);
  const payable = balances.filter((w) => w.due > 0);
  const projects = await projectOptions();
  const wmap = new Map(balances.map((w) => [w.id, w.name]));
  const pmap = new Map(projects.map((p) => [p.id, p.code]));
  const advances = (await find<any>('labour_advances')).sort((x, y) => y.adv_date.localeCompare(x.adv_date) || y.id - x.id).slice(0, 30)
    .map((a) => ({ ...a, worker: wmap.get(a.worker_id), project_code: a.project_id ? pmap.get(a.project_id) : null }));
  const payments = (await find<any>('wage_payments')).sort((x, y) => y.pay_date.localeCompare(x.pay_date) || y.id - x.id).slice(0, 30)
    .map((p) => ({ ...p, worker: wmap.get(p.worker_id) }));
  const totalDue = payable.reduce((s, w) => s + w.due, 0);
  const totalAdv = balances.reduce((s, w) => s + w.advance_balance, 0);

  return (
    <>
      <PageHeader title="Advances & Wage Payments" subtitle="Give advances, then settle wages and recover advances in one go." />
      <LabourTabs active="wages" />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Wages due" value={inr(totalDue)} sub={`Up to ${fmtDate(upto)}`} tone={totalDue > 0 ? 'warn' : undefined} />
        <StatCard label="Advances outstanding" value={inr(totalAdv)} sub="To be recovered" />
        <StatCard label="Workers to pay" value={String(payable.length)} />
      </div>

      <Card title="Give advance" className="mb-6">
        <ActionForm action={addAdvance} submitLabel="Record advance" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <SelectField label="Worker" name="worker_id" required placeholder="— Select —" options={balances.filter((w) => w.active).map((w) => ({ value: w.id, label: w.name }))} />
            <SelectField label="Site" name="project_id" placeholder="— Optional —" options={projects.map((p) => ({ value: p.id, label: p.code }))} />
            <Field label="Date" name="adv_date" type="date" required defaultValue={today()} />
            <Field label="Amount (₹)" name="amount" type="number" min={0} required />
            <Field label="Note" name="note" />
          </div>
        </ActionForm>
      </Card>

      <Card title="Settle wages" className="mb-6" pad={false}>
        <div className="border-b border-slate-100 p-4">
          <FilterBar reset="/labour/wages"><Field label="Wages accrued up to" name="upto" type="date" defaultValue={upto} /></FilterBar>
        </div>
        {payable.length === 0 ? <Empty>No wages due up to this date.</Empty> : (
          <ActionForm action={settleWages} submitLabel="Pay selected workers" className="p-5">
            <input type="hidden" name="upto" value={upto} />
            <div className="mb-4 grid gap-4 sm:grid-cols-3">
              <Field label="Payment date" name="pay_date" type="date" required defaultValue={today()} />
              <SelectField label="Mode" name="mode" options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} defaultValue="Cash" />
            </div>
            <div className="overflow-x-auto">
              <table className="tbl">
                <thead><tr><th className="w-10" /><th>Worker</th><th>Trade</th><th className="num">Wages due</th><th className="num">Advance balance</th><th className="w-40">Recover advance</th></tr></thead>
                <tbody>
                  {payable.map((w) => (
                    <tr key={w.id}>
                      <td><input type="checkbox" name={`pay_${w.id}`} defaultChecked className="h-4 w-4 rounded border-slate-300" /></td>
                      <td className="font-medium">{w.name}</td><td>{w.trade}</td>
                      <td className="num">{amt(w.due)}</td><td className="num">{amt(w.advance_balance)}</td>
                      <td><input name={`rec_${w.id}`} type="number" min={0} step="any" defaultValue={Math.min(w.due, w.advance_balance) || ''} className="input" placeholder="0" /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-slate-400">Net paid = wages due − advance recovered. Recovery is capped at the advance balance.</p>
          </ActionForm>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Recent advances" pad={false}>
          {advances.length === 0 ? <Empty>None.</Empty> : (
            <table className="tbl"><tbody>
              {advances.map((a) => (
                <tr key={a.id}><td className="whitespace-nowrap">{fmtDate(a.adv_date)}</td><td className="font-medium">{a.worker}<div className="text-xs text-slate-400">{a.project_code} {a.note}</div></td><td className="num">{amt(a.amount)}</td><td className="text-right"><DeleteButton action={deleteAdvance} id={a.id} /></td></tr>
              ))}
            </tbody></table>
          )}
        </Card>
        <Card title="Wage payments" pad={false}>
          {payments.length === 0 ? <Empty>None.</Empty> : (
            <table className="tbl">
              <thead><tr><th>Date</th><th>Worker</th><th className="num">Gross</th><th className="num">Adv. rec.</th><th className="num">Net</th><th /></tr></thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}><td className="whitespace-nowrap">{fmtDate(p.pay_date)}</td><td className="font-medium">{p.worker}</td><td className="num">{amt(p.gross)}</td><td className="num">{amt(p.advance_recovered)}</td><td className="num font-semibold">{amt(p.net_paid)}</td><td className="text-right"><DeleteButton action={deleteWagePayment} id={p.id} /></td></tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </>
  );
}
