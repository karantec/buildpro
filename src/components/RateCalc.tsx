'use client';

import { useState } from 'react';
import { amt } from '@/lib/utils';

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const r4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;
const SLABS = [0, 5, 12, 18, 28];

/** Material master: rate (ex-GST) + GST % → total rate. Typing the total rate back-calculates the base rate. */
export function MaterialRateFields({ rate, gst }: { rate?: number; gst?: number }) {
  const [r, setR] = useState(String(rate ?? 0));
  const [g, setG] = useState(String(gst ?? 18));
  const total = r2((Number(r) || 0) * (1 + (Number(g) || 0) / 100));
  return (
    <>
      <div>
        <label className="label" htmlFor="rate">Rate (ex-GST)</label>
        <input id="rate" name="rate" type="number" step="any" min={0} value={r} onChange={(e) => setR(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="gst_rate">GST %</label>
        <select id="gst_rate" name="gst_rate" value={g} onChange={(e) => setG(e.target.value)} className="input">
          {SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="total_rate">Total rate (incl. GST)</label>
        <input
          id="total_rate" type="number" step="any" min={0} value={total}
          onChange={(e) => setR(String(r4((Number(e.target.value) || 0) / (1 + (Number(g) || 0) / 100))))}
          className="input font-semibold" aria-describedby="total_hint"
        />
        <p id="total_hint" className="mt-1 text-xs text-slate-400">Type the total and the base rate is worked out.</p>
      </div>
    </>
  );
}

type Mat = { id: number; name: string; unit: string; rate: number; gst_rate: number };

/** Stock purchase fields: qty × rate + GST = total amount (editable both ways), with challan / GST bill uploads. */
export function PurchaseFields({ materials, projects, vendors, today, defaultProject }: {
  materials: Mat[]; projects: { id: number; code: string; name: string }[]; vendors: string[]; today: string; defaultProject?: number | null;
}) {
  const [mat, setMat] = useState('');
  const [qty, setQty] = useState('');
  const [rate, setRate] = useState('');
  const [gst, setGst] = useState('18');
  const [unit, setUnit] = useState('');
  const q = Number(qty) || 0;
  const rt = Number(rate) || 0;
  const g = Number(gst) || 0;
  const base = r2(q * rt);
  const gstAmt = r2((base * g) / 100);
  const total = r2(base + gstAmt);

  const pick = (id: string) => {
    setMat(id);
    const m = materials.find((x) => String(x.id) === id);
    if (m) { setUnit(m.unit); setGst(String(m.gst_rate)); if (m.rate > 0) setRate(String(m.rate)); }
  };

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="lg:col-span-2">
          <label className="label" htmlFor="p_mat">Material *</label>
          <select id="p_mat" name="material_id" required value={mat} onChange={(e) => pick(e.target.value)} className="input">
            <option value="">— Select —</option>
            {materials.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>)}
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className="label" htmlFor="p_vendor">Supplier / vendor</label>
          <input id="p_vendor" name="vendor_name" list="p-vendors" className="input" autoComplete="off" placeholder="Type or pick" />
          <datalist id="p-vendors">{vendors.map((v) => <option key={v} value={v} />)}</datalist>
        </div>
        <div>
          <label className="label" htmlFor="p_site">Deliver to</label>
          <select id="p_site" name="project_id" defaultValue={defaultProject ?? ''} className="input">
            <option value="">Central store</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="p_date">Date *</label>
          <input id="p_date" name="move_date" type="date" required defaultValue={today} className="input" />
        </div>

        <div>
          <label className="label" htmlFor="p_qty">Quantity * {unit && <span className="normal-case text-slate-400">({unit})</span>}</label>
          <input id="p_qty" name="qty" type="number" step="any" min={0} required value={qty} onChange={(e) => setQty(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="p_rate">Rate / unit (ex-GST)</label>
          <input id="p_rate" name="rate" type="number" step="any" min={0} value={rate} onChange={(e) => setRate(e.target.value)} className="input" />
        </div>
        <div>
          <label className="label" htmlFor="p_gst">GST %</label>
          <select id="p_gst" name="gst_rate" value={gst} onChange={(e) => setGst(e.target.value)} className="input">
            {SLABS.map((s) => <option key={s} value={s}>{s}%</option>)}
          </select>
        </div>
        <div>
          <label className="label">Amount (ex-GST)</label>
          <input readOnly value={amt(base)} className="input tabular-nums" tabIndex={-1} />
        </div>
        <div>
          <label className="label">GST amount</label>
          <input readOnly value={amt(gstAmt)} className="input tabular-nums" tabIndex={-1} />
        </div>
        <div>
          <label className="label" htmlFor="p_total">Total amount (incl. GST)</label>
          <input
            id="p_total" type="number" step="any" min={0} value={total || ''}
            onChange={(e) => {
              const t = Number(e.target.value) || 0;
              if (q > 0) setRate(String(r4(t / (q * (1 + g / 100)))));
            }}
            className="input font-bold" placeholder="0.00"
          />
        </div>

        <div className="lg:col-span-3">
          <label className="label" htmlFor="p_challan">Challan (PDF / photo)</label>
          <input id="p_challan" name="challan" type="file" accept=".pdf,image/*" className="input file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-xs" />
        </div>
        <div className="lg:col-span-3">
          <label className="label" htmlFor="p_gstbill">GST bill (PDF / photo)</label>
          <input id="p_gstbill" name="gst_bill" type="file" accept=".pdf,image/*" className="input file:mr-3 file:rounded file:border-0 file:bg-slate-100 file:px-2 file:py-1 file:text-xs" />
        </div>
        <div className="sm:col-span-2 lg:col-span-6">
          <label className="label" htmlFor="p_note">Note</label>
          <input id="p_note" name="note" className="input" placeholder="Challan no., vehicle no., remarks…" />
        </div>
      </div>
    </>
  );
}
