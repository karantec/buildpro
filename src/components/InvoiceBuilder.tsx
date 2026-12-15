'use client';

import { useActionState, useMemo, useState, startTransition } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { createInvoice } from '@/lib/actions/billing';
import { amt, inr, qtyFmt } from '@/lib/utils';

type BoqLine = { id: number; item_no: string; description: string; unit: string; quantity: number; prev: number; rate: number };
type Extra = { key: number; description: string; unit: string; qty: string; rate: string };
type Project = {
  id: number; code: string; name: string; gst_rate: number; retention_pct: number; tds_pct: number;
  advance_recovery_pct: number; advance_balance: number; next_ra: number; intra: boolean; boq: BoqLine[];
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export default function InvoiceBuilder({ projects, initialId, today }: { projects: Project[]; initialId: number; today: string }) {
  const [state, run, pending] = useActionState(createInvoice, null);
  const [pid, setPid] = useState(initialId || projects[0]?.id || 0);
  const project = projects.find((p) => p.id === pid);
  const [qty, setQty] = useState<Record<number, string>>({});
  const [extras, setExtras] = useState<Extra[]>([]);
  const [gst, setGst] = useState<string>('');
  const [ret, setRet] = useState<string>('');
  const [tds, setTds] = useState<string>('');
  const [adv, setAdv] = useState<string>('');
  const [other, setOther] = useState('0');

  const onProject = (id: number) => {
    setPid(id); setQty({}); setExtras([]); setGst(''); setRet(''); setTds(''); setAdv('');
  };

  const gstV = Number(gst === '' ? project?.gst_rate ?? 0 : gst);
  const retV = Number(ret === '' ? project?.retention_pct ?? 0 : ret);
  const tdsV = Number(tds === '' ? project?.tds_pct ?? 0 : tds);

  const calc = useMemo(() => {
    const boqAmt = (project?.boq ?? []).reduce((s, b) => s + r2((Number(qty[b.id]) || 0) * b.rate), 0);
    const exAmt = extras.reduce((s, e) => s + r2((Number(e.qty) || 0) * (Number(e.rate) || 0)), 0);
    const gross = r2(boqAmt + exAmt);
    const tax = r2((gross * gstV) / 100);
    const total = Math.round(gross + tax);
    const retention = r2((gross * retV) / 100);
    const tdsAmt = r2((gross * tdsV) / 100);
    const defaultAdv = Math.min(project?.advance_balance ?? 0, r2((gross * (project?.advance_recovery_pct ?? 0)) / 100));
    const advV = adv === '' ? defaultAdv : Number(adv) || 0;
    const otherV = Number(other) || 0;
    return { gross, tax, total, retention, tdsAmt, advV, otherV, net: r2(total - retention - tdsAmt - advV - otherV), defaultAdv };
  }, [project, qty, extras, gstV, retV, tdsV, adv, other]);

  if (!project) return <div className="card p-8 text-center text-slate-500">Create a project with a client first.</div>;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const lines = [
      ...project.boq.filter((b) => Number(qty[b.id]) > 0).map((b) => ({ boq_item_id: b.id, this_qty: Number(qty[b.id]), rate: b.rate })),
      ...extras.filter((x) => Number(x.qty) !== 0).map((x) => ({ description: x.description, unit: x.unit, this_qty: Number(x.qty), rate: Number(x.rate) || 0 })),
    ];
    fd.set('lines', JSON.stringify(lines));
    fd.set('gst_rate', String(gstV));
    fd.set('retention_pct', String(retV));
    fd.set('tds_pct', String(tdsV));
    fd.set('advance_recovery', String(calc.advV));
    startTransition(() => run(fd));
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      {state?.error && <div className="alert-error" role="alert">{state.error}</div>}

      <section className="card p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="label">Project</label>
            <select name="project_id" value={pid} onChange={(e) => onProject(Number(e.target.value))} className="input">
              {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
            </select>
          </div>
          <div><label className="label">Bill type</label>
            <select name="inv_type" className="input" defaultValue="RA"><option value="RA">RA bill</option><option value="FINAL">Final bill</option></select></div>
          <div><label className="label">RA no.</label><input name="ra_no" key={project.id} type="number" min={1} defaultValue={project.next_ra} className="input" /></div>
          <div><label className="label">Invoice date</label><input name="inv_date" type="date" defaultValue={today} required className="input" /></div>
          <div><label className="label">Due date</label><input name="due_date" type="date" className="input" /></div>
          <div><label className="label">Period from</label><input name="period_from" type="date" className="input" /></div>
          <div><label className="label">Period to</label><input name="period_to" type="date" className="input" /></div>
        </div>
      </section>

      <section className="card">
        <div className="border-b border-slate-100 px-5 py-3.5"><h2 className="text-sm font-bold">Work done this bill</h2>
          <p className="text-xs text-slate-500">Enter the quantity executed since the last bill. Previous quantities come from earlier invoices.</p></div>
        {project.boq.length === 0 ? (
          <div className="px-5 py-8 text-center text-sm text-slate-500">This project has no BOQ. Add one, or use the extra lines below.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>No.</th><th>Description</th><th>Unit</th><th className="num">BOQ qty</th><th className="num">Previous</th><th className="num">Rate</th><th className="w-32">This bill qty</th><th className="num">Cumulative %</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {project.boq.map((b) => {
                  const q = Number(qty[b.id]) || 0;
                  const cum = b.quantity > 0 ? ((b.prev + q) / b.quantity) * 100 : 0;
                  return (
                    <tr key={b.id}>
                      <td className="font-medium">{b.item_no}</td><td className="min-w-52">{b.description}</td><td>{b.unit}</td>
                      <td className="num">{qtyFmt(b.quantity)}</td><td className="num">{qtyFmt(b.prev)}</td><td className="num">{amt(b.rate)}</td>
                      <td><input type="number" min={0} step="any" value={qty[b.id] ?? ''} onChange={(e) => setQty({ ...qty, [b.id]: e.target.value })} className="input" placeholder="0" /></td>
                      <td className={`num ${cum > 100.001 ? 'font-semibold text-red-600' : 'text-slate-500'}`}>{cum.toFixed(1)}%</td>
                      <td className="num font-medium">{q ? amt(q * b.rate) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-slate-100 p-5">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-bold">Extra / non-BOQ items</h3>
            <button type="button" className="btn-ghost btn-sm" onClick={() => setExtras([...extras, { key: Date.now(), description: '', unit: 'LS', qty: '1', rate: '' }])}><Plus className="h-3.5 w-3.5" /> Add line</button>
          </div>
          {extras.map((x, i) => (
            <div key={x.key} className="mb-2 grid grid-cols-12 gap-2">
              <input className="input col-span-5" placeholder="Description" value={x.description} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, description: e.target.value } : y)))} />
              <input className="input col-span-2" placeholder="Unit" value={x.unit} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, unit: e.target.value } : y)))} />
              <input className="input col-span-2" type="number" step="any" placeholder="Qty" value={x.qty} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, qty: e.target.value } : y)))} />
              <input className="input col-span-2" type="number" step="any" placeholder="Rate" value={x.rate} onChange={(e) => setExtras(extras.map((y, j) => (j === i ? { ...y, rate: e.target.value } : y)))} />
              <button type="button" aria-label="Remove line" className="col-span-1 text-red-500 hover:text-red-700" onClick={() => setExtras(extras.filter((_, j) => j !== i))}><Trash2 className="mx-auto h-4 w-4" /></button>
            </div>
          ))}
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="allow_excess" className="h-4 w-4 rounded border-slate-300" /> Allow excess quantity over BOQ (approved extra work)</label>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 text-sm font-bold">Tax & deductions</h2>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="label">GST %</label><input type="number" step="any" min={0} max={28} value={gst === '' ? project.gst_rate : gst} onChange={(e) => setGst(e.target.value)} className="input" /></div>
            <div><label className="label">Retention %</label><input type="number" step="any" min={0} max={100} value={ret === '' ? project.retention_pct : ret} onChange={(e) => setRet(e.target.value)} className="input" /></div>
            <div><label className="label">TDS %</label><input type="number" step="any" min={0} max={100} value={tds === '' ? project.tds_pct : tds} onChange={(e) => setTds(e.target.value)} className="input" /></div>
            <div><label className="label">Advance recovery (₹)</label><input type="number" step="any" min={0} value={adv === '' ? calc.defaultAdv : adv} onChange={(e) => setAdv(e.target.value)} className="input" />
              <p className="mt-1 text-xs text-slate-400">Balance available {inr(project.advance_balance)}</p></div>
            <div><label className="label">Other deduction (₹)</label><input type="number" step="any" min={0} value={other} onChange={(e) => setOther(e.target.value)} className="input" /></div>
            <div><label className="label">Deduction note</label><input name="other_deduction_note" className="input" placeholder="Penalty, material issued…" /></div>
          </div>
          <input type="hidden" name="other_deduction" value={other} />
          <div className="mt-4"><label className="label">Notes</label><textarea name="notes" rows={2} className="input" /></div>
          <p className="mt-3 text-xs text-slate-400">Supply is treated as {project.intra ? 'intra-state (CGST + SGST)' : 'inter-state (IGST)'} based on the project's place of supply.</p>
        </section>

        <section className="card p-5">
          <h2 className="mb-3 text-sm font-bold">Bill summary</h2>
          <dl className="space-y-2 text-sm">
            <Row l="Work value (taxable)" v={calc.gross} />
            <Row l={project.intra ? `CGST + SGST @ ${gstV}%` : `IGST @ ${gstV}%`} v={calc.tax} />
            <Row l="Invoice total (rounded)" v={calc.total} strong />
            <Row l={`Less retention ${retV}%`} v={-calc.retention} />
            <Row l={`Less TDS ${tdsV}%`} v={-calc.tdsAmt} />
            <Row l="Less advance recovery" v={-calc.advV} />
            <Row l="Less other deduction" v={-calc.otherV} />
            <div className="flex justify-between border-t-2 border-slate-200 pt-3 text-lg font-bold"><dt>Net payable by client</dt><dd className="tabular-nums">{inr(calc.net)}</dd></div>
          </dl>
          <button type="submit" disabled={pending || calc.gross <= 0} className="btn-primary mt-5 w-full">
            {pending && <Loader2 className="h-4 w-4 animate-spin" />} Generate invoice
          </button>
        </section>
      </div>
    </form>
  );
}

function Row({ l, v, strong }: { l: string; v: number; strong?: boolean }) {
  return (
    <div className={`flex justify-between ${strong ? 'font-semibold' : 'text-slate-600'}`}>
      <dt>{l}</dt><dd className={`tabular-nums ${v < 0 ? 'text-red-600' : ''}`}>{v < 0 ? '−' : ''}{amt(Math.abs(v))}</dd>
    </div>
  );
}
