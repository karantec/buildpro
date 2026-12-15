'use client';

import { startTransition, useActionState, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { saveQuotation } from '@/lib/actions/quotations';
import { GST_SLABS, STATES, UNITS, amt, r2 } from '@/lib/utils';

type Vendor = { id: number; name: string; gstin: string | null; address: string | null; state_code: string | null };
type Line = { material_name: string; hsn: string; unit: string; qty: string; rate: string };
type Init = { id?: number; work_name?: string; quote_name?: string; project_id?: number | null; vendor_id?: number | null; agency_name?: string; agency_address?: string | null; agency_gstin?: string | null; state_code?: string | null; gst_rate?: number; quote_date?: string; valid_until?: string | null; status?: string; notes?: string | null; lines?: { material_name: string; hsn: string | null; unit: string; qty: number; rate: number }[] };

export default function QuotationBuilder({ vendors, projects, materials, works, today, companyState, init }: {
  vendors: Vendor[]; projects: { id: number; code: string; name: string }[]; materials: { name: string; unit: string; hsn: string | null; gst_rate: number }[];
  works: string[]; today: string; companyState: string; init?: Init;
}) {
  const [state, run, pending] = useActionState(saveQuotation, null);
  const [vendorId, setVendorId] = useState(String(init?.vendor_id ?? ''));
  const [agency, setAgency] = useState(init?.agency_name ?? '');
  const [address, setAddress] = useState(init?.agency_address ?? '');
  const [gstin, setGstin] = useState(init?.agency_gstin ?? '');
  const [stateCode, setStateCode] = useState(init?.state_code ?? '');
  const [gst, setGst] = useState(String(init?.gst_rate ?? 18));
  const blank = (): Line => ({ material_name: '', hsn: '', unit: 'Nos', qty: '1', rate: '' });
  const [lines, setLines] = useState<Line[]>(init?.lines?.length ? init.lines.map((l) => ({ material_name: l.material_name, hsn: l.hsn ?? '', unit: l.unit, qty: String(l.qty), rate: String(l.rate) })) : [blank()]);

  const pickVendor = (id: string) => {
    setVendorId(id);
    const v = vendors.find((x) => String(x.id) === id);
    if (v) { setAgency(v.name); setAddress(v.address ?? ''); setGstin(v.gstin ?? ''); setStateCode(v.state_code ?? (v.gstin ? v.gstin.slice(0, 2) : '')); }
  };
  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pickMaterial = (i: number, name: string) => {
    const m = materials.find((x) => x.name.toLowerCase() === name.toLowerCase());
    setLine(i, m ? { material_name: name, unit: m.unit, hsn: m.hsn ?? '' } : { material_name: name });
  };
  const taxable = lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0);
  const tax = r2((taxable * (Number(gst) || 0)) / 100);
  const effState = stateCode || (gstin.length >= 2 ? gstin.slice(0, 2) : '');
  const intra = !effState || effState === companyState;

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    fd.set('lines', JSON.stringify(lines.map((l) => ({ material_name: l.material_name, hsn: l.hsn, unit: l.unit, qty: Number(l.qty) || 0, rate: Number(l.rate) || 0 }))));
    startTransition(() => run(fd));
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      {state?.error && <div className="alert-error" role="alert">{state.error}</div>}
      {init?.id && <input type="hidden" name="id" value={init.id} />}
      <div className="card p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-700">Quotation</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <label className="label" htmlFor="work_name">Work / requirement</label>
            <input id="work_name" name="work_name" list="works" required defaultValue={init?.work_name} placeholder="e.g. Foundation steel supply" className="input" />
            <datalist id="works">{works.map((w) => <option key={w} value={w} />)}</datalist>
            <p className="mt-1 text-xs text-slate-400">Quotations with the same work name are compared side by side.</p>
          </div>
          <div className="lg:col-span-2"><label className="label" htmlFor="quote_name">Quotation name / ref.</label><input id="quote_name" name="quote_name" required defaultValue={init?.quote_name} className="input" /></div>
          <div><label className="label" htmlFor="quote_date">Date</label><input id="quote_date" name="quote_date" type="date" required defaultValue={init?.quote_date ?? today} className="input" /></div>
          <div><label className="label" htmlFor="valid_until">Valid until</label><input id="valid_until" name="valid_until" type="date" defaultValue={init?.valid_until ?? ''} className="input" /></div>
          <div>
            <label className="label" htmlFor="project_id">Project (optional)</label>
            <select id="project_id" name="project_id" defaultValue={init?.project_id ?? ''} className="input"><option value="">—</option>{projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</select>
          </div>
          <div>
            <label className="label" htmlFor="status">Status</label>
            <select id="status" name="status" defaultValue={init?.status ?? 'Received'} className="input">{['Received', 'Accepted', 'Rejected'].map((s) => <option key={s}>{s}</option>)}</select>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-700">Agency (GST is calculated on this party's state)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label" htmlFor="vendor_id">Pick from vendors</label>
            <select id="vendor_id" name="vendor_id" value={vendorId} onChange={(e) => pickVendor(e.target.value)} className="input"><option value="">— Type manually —</option>{vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select>
          </div>
          <div className="lg:col-span-2"><label className="label" htmlFor="agency_name">Agency name</label><input id="agency_name" name="agency_name" required value={agency} onChange={(e) => setAgency(e.target.value)} className="input" /></div>
          <div><label className="label" htmlFor="agency_gstin">GSTIN</label><input id="agency_gstin" name="agency_gstin" maxLength={15} value={gstin} onChange={(e) => setGstin(e.target.value.toUpperCase())} className="input font-mono" /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="agency_address">Address</label><textarea id="agency_address" name="agency_address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="input" /></div>
          <div>
            <label className="label" htmlFor="state_code">State</label>
            <select id="state_code" name="state_code" value={stateCode} onChange={(e) => setStateCode(e.target.value)} className="input"><option value="">Auto from GSTIN</option>{STATES.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
          </div>
          <div>
            <label className="label" htmlFor="gst_rate">GST %</label>
            <select id="gst_rate" name="gst_rate" value={gst} onChange={(e) => setGst(e.target.value)} className="input">{GST_SLABS.map((g) => <option key={g} value={g}>{g}%</option>)}</select>
          </div>
        </div>
      </div>

      <div className="card p-5">
        <h2 className="mb-4 text-sm font-semibold text-slate-700">Materials & rates</h2>
        <datalist id="mat-names">{materials.map((m) => <option key={m.name} value={m.name} />)}</datalist>
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={i} className="grid items-end gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4"><label className="label">Material</label><input list="mat-names" value={l.material_name} onChange={(e) => pickMaterial(i, e.target.value)} className="input" /></div>
              <div className="sm:col-span-2"><label className="label">HSN</label><input value={l.hsn} onChange={(e) => setLine(i, { hsn: e.target.value })} className="input" /></div>
              <div className="sm:col-span-1"><label className="label">Unit</label><select value={l.unit} onChange={(e) => setLine(i, { unit: e.target.value })} className="input">{(UNITS.includes(l.unit as any) ? UNITS : [...UNITS, l.unit]).map((u) => <option key={u}>{u}</option>)}</select></div>
              <div className="sm:col-span-1"><label className="label">Qty</label><input type="number" step="any" min={0} value={l.qty} onChange={(e) => setLine(i, { qty: e.target.value })} className="input" /></div>
              <div className="sm:col-span-2"><label className="label">Rate (ex-GST)</label><input type="number" step="any" min={0} value={l.rate} onChange={(e) => setLine(i, { rate: e.target.value })} className="input" /></div>
              <div className="flex items-center justify-between gap-2 sm:col-span-2">
                <span className="text-sm font-semibold tabular-nums">{amt((Number(l.qty) || 0) * (Number(l.rate) || 0))}</span>
                <button type="button" aria-label="Remove line" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((_, j) => j !== i) : ls))} className="text-slate-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
              </div>
            </div>
          ))}
        </div>
        <button type="button" onClick={() => setLines((ls) => [...ls, blank()])} className="btn-ghost mt-4"><Plus className="h-4 w-4" /> Add material</button>
        <div className="mt-5 ml-auto max-w-xs space-y-1 text-sm tabular-nums">
          <div className="flex justify-between"><span>Taxable</span><span>{amt(taxable)}</span></div>
          {intra ? <><div className="flex justify-between text-slate-500"><span>CGST {Number(gst) / 2}%</span><span>{amt(tax / 2)}</span></div><div className="flex justify-between text-slate-500"><span>SGST {Number(gst) / 2}%</span><span>{amt(tax / 2)}</span></div></>
            : <div className="flex justify-between text-slate-500"><span>IGST {gst}%</span><span>{amt(tax)}</span></div>}
          <div className="flex justify-between border-t pt-1 font-semibold"><span>Total</span><span>{amt(r2(taxable + tax))}</span></div>
        </div>
        <div className="mt-4"><label className="label" htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={2} defaultValue={init?.notes ?? ''} className="input" /></div>
      </div>
      <button type="submit" disabled={pending} className="btn-primary">{pending && <Loader2 className="h-4 w-4 animate-spin" />}{init?.id ? 'Save quotation' : 'Create quotation'}</button>
    </form>
  );
}
