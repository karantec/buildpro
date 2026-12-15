'use client';

import { startTransition, useActionState, useMemo, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { createBill } from '@/lib/actions/purchases';
import { amt, inr } from '@/lib/utils';

type Vendor = { id: number; name: string; tds_pct: number; state_code: string | null };
type Material = { id: number; name: string; unit: string; hsn: string | null; gst_rate: number };
type Project = { id: number; code: string; name: string };
type Line = { key: number; material_id: string; description: string; hsn_sac: string; project_id: string; cost_head: string; qty: string; unit: string; rate: string; gst_rate: string };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const blank = (): Line => ({ key: Math.random(), material_id: '', description: '', hsn_sac: '', project_id: '', cost_head: 'Subcontract', qty: '1', unit: '', rate: '', gst_rate: '18' });

export default function BillBuilder({ vendors, materials, projects, companyState, today }: {
  vendors: Vendor[]; materials: Material[]; projects: Project[]; companyState: string; today: string;
}) {
  const [state, run, pending] = useActionState(createBill, null);
  const [vendorId, setVendorId] = useState('');
  const [lines, setLines] = useState<Line[]>([blank()]);
  const [tds, setTds] = useState('');
  const vendor = vendors.find((v) => String(v.id) === vendorId);
  const intra = !vendor?.state_code || vendor.state_code === companyState;
  const tdsV = tds === '' ? vendor?.tds_pct ?? 0 : Number(tds);

  const set = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pickMaterial = (i: number, id: string) => {
    const m = materials.find((x) => String(x.id) === id);
    set(i, m ? { material_id: id, description: m.name, unit: m.unit, hsn_sac: m.hsn ?? '', gst_rate: String(m.gst_rate) } : { material_id: '' });
  };

  const t = useMemo(() => {
    let taxable = 0, tax = 0;
    for (const l of lines) {
      const tx = r2((Number(l.qty) || 0) * (Number(l.rate) || 0));
      taxable += tx; tax += r2((tx * (Number(l.gst_rate) || 0)) / 100);
    }
    const tdsAmt = r2((taxable * tdsV) / 100);
    return { taxable: r2(taxable), tax: r2(tax), total: r2(taxable + tax), tdsAmt, net: r2(taxable + tax - tdsAmt) };
  }, [lines, tdsV]);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('lines', JSON.stringify(lines.map((l) => ({
      description: l.description, hsn_sac: l.hsn_sac, material_id: l.material_id ? Number(l.material_id) : null, project_id: l.project_id ? Number(l.project_id) : null,
      cost_head: l.cost_head, qty: Number(l.qty), unit: l.unit, rate: Number(l.rate), gst_rate: Number(l.gst_rate),
    }))));
    fd.set('tds_pct', String(tdsV));
    startTransition(() => run(fd));
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      {state?.error && <div className="alert-error" role="alert">{state.error}</div>}
      <section className="card p-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2"><label className="label">Vendor *</label>
            <select name="vendor_id" required value={vendorId} onChange={(e) => { setVendorId(e.target.value); setTds(''); }} className="input">
              <option value="">— Select vendor —</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
          <div><label className="label">Vendor bill no. *</label><input name="bill_no" required className="input" /></div>
          <div><label className="label">Bill date *</label><input name="bill_date" type="date" required defaultValue={today} className="input" /></div>
          <div><label className="label">Due date</label><input name="due_date" type="date" className="input" /></div>
        </div>
        {vendor && <p className="mt-3 text-xs text-slate-500">GST type: {intra ? 'CGST + SGST (same state)' : 'IGST (other state)'}</p>}
      </section>

      <section className="card">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <div><h2 className="text-sm font-bold">Items</h2><p className="text-xs text-slate-500">Pick a material to add it to stock automatically. Leave material blank for services (subcontract, hire).</p></div>
          <button type="button" className="btn-ghost btn-sm" onClick={() => setLines([...lines, blank()])}><Plus className="h-3.5 w-3.5" /> Add line</button>
        </div>
        <div className="space-y-4 p-5">
          {lines.map((l, i) => (
            <div key={l.key} className="rounded-lg border border-slate-200 p-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-12">
                <div className="lg:col-span-3"><label className="label">Material</label>
                  <select value={l.material_id} onChange={(e) => pickMaterial(i, e.target.value)} className="input"><option value="">— Service / other —</option>{materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
                <div className="lg:col-span-4"><label className="label">Description *</label><input value={l.description} onChange={(e) => set(i, { description: e.target.value })} className="input" /></div>
                <div className="lg:col-span-3"><label className="label">Charge to site</label>
                  <select value={l.project_id} onChange={(e) => set(i, { project_id: e.target.value })} className="input"><option value="">{l.material_id ? 'Central store' : 'Overhead (no site)'}</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select></div>
                {!l.material_id && <div className="lg:col-span-2"><label className="label">Cost head</label>
                  <select value={l.cost_head} onChange={(e) => set(i, { cost_head: e.target.value })} className="input"><option>Subcontract</option><option>Equipment</option><option>Other</option></select></div>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-12">
                <div className="lg:col-span-2"><label className="label">HSN / SAC</label><input value={l.hsn_sac} onChange={(e) => set(i, { hsn_sac: e.target.value })} className="input" /></div>
                <div className="lg:col-span-2"><label className="label">Qty *</label><input type="number" step="any" min={0} value={l.qty} onChange={(e) => set(i, { qty: e.target.value })} className="input" /></div>
                <div className="lg:col-span-2"><label className="label">Unit</label><input value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} className="input" /></div>
                <div className="lg:col-span-2"><label className="label">Rate (ex-GST) *</label><input type="number" step="any" min={0} value={l.rate} onChange={(e) => set(i, { rate: e.target.value })} className="input" /></div>
                <div className="lg:col-span-2"><label className="label">GST %</label>
                  <select value={l.gst_rate} onChange={(e) => set(i, { gst_rate: e.target.value })} className="input">{[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}%</option>)}</select></div>
                <div className="flex items-end justify-between gap-2 lg:col-span-2">
                  <div className="text-right"><div className="label">Amount</div><div className="py-2 text-sm font-semibold tabular-nums">{amt((Number(l.qty) || 0) * (Number(l.rate) || 0))}</div></div>
                  {lines.length > 1 && <button type="button" aria-label="Remove line" onClick={() => setLines(lines.filter((_, j) => j !== i))} className="mb-2 text-red-500 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>}
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-4 p-5">
          <div><label className="label">TDS % deducted</label><input type="number" step="any" min={0} max={30} value={tds === '' ? tdsV : tds} onChange={(e) => setTds(e.target.value)} className="input" />
            <p className="mt-1 text-xs text-slate-400">Defaults from the vendor. Deducted from the amount payable.</p></div>
          <label className="flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="itc_eligible" defaultChecked className="h-4 w-4 rounded border-slate-300" /> Input tax credit (ITC) eligible</label>
          <div><label className="label">Notes</label><textarea name="notes" rows={2} className="input" /></div>
        </section>
        <section className="card p-5">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between text-slate-600"><dt>Taxable value</dt><dd className="tabular-nums">{amt(t.taxable)}</dd></div>
            <div className="flex justify-between text-slate-600"><dt>{intra ? 'CGST + SGST' : 'IGST'}</dt><dd className="tabular-nums">{amt(t.tax)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Bill total</dt><dd className="tabular-nums">{amt(t.total)}</dd></div>
            <div className="flex justify-between text-slate-600"><dt>Less TDS {tdsV}%</dt><dd className="tabular-nums text-red-600">−{amt(t.tdsAmt)}</dd></div>
            <div className="flex justify-between border-t-2 border-slate-200 pt-3 text-lg font-bold"><dt>Net payable</dt><dd className="tabular-nums">{inr(t.net)}</dd></div>
          </dl>
          <button type="submit" disabled={pending || t.taxable <= 0} className="btn-primary mt-5 w-full">{pending && <Loader2 className="h-4 w-4 animate-spin" />} Save vendor bill</button>
        </section>
      </div>
    </form>
  );
}
