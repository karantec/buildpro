'use client';

import { useState } from 'react';
import { amt } from '@/lib/utils';

/** Worker wage entry: choose Full day or Half day as the typed rate; the other is calculated from the half-day share. */
export function WorkerWageFields({ daily, half }: { daily?: number; half?: number }) {
  const initPct = daily && half ? Math.round((half / daily) * 100) : 50;
  const [basis, setBasis] = useState<'FULL' | 'HALF'>('FULL');
  const [pct, setPct] = useState(String(initPct));
  const [val, setVal] = useState(daily ? String(daily) : '');
  const p = Math.min(100, Math.max(1, Number(pct) || 50));
  const v = Number(val) || 0;
  const full = basis === 'FULL' ? v : Math.round(((v * 100) / p) * 100) / 100;
  const hlf = basis === 'HALF' ? v : Math.round(((v * p) / 100) * 100) / 100;
  return (
    <>
      <div className="lg:col-span-2">
        <span className="label">Wage rate is for</span>
        <div className="flex gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
          {(['FULL', 'HALF'] as const).map((b) => (
            <label key={b} className="flex items-center gap-2">
              <input type="radio" name="wage_basis" value={b} checked={basis === b}
                onChange={() => { setBasis(b); setVal(String(b === 'FULL' ? full || '' : hlf || '')); }} />
              {b === 'FULL' ? 'Full day' : 'Half day'}
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="wage_amount">{basis === 'FULL' ? 'Full-day wage (₹)' : 'Half-day wage (₹)'}</label>
        <input id="wage_amount" name="wage_amount" type="number" step="any" min={0} required value={val} onChange={(e) => setVal(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="half_pct">Half day = % of full</label>
        <input id="half_pct" name="half_pct" type="number" min={1} max={100} value={pct} onChange={(e) => setPct(e.target.value)} className="input" />
      </div>
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm lg:col-span-2">
        <div className="text-xs uppercase tracking-wide text-slate-500">Calculated</div>
        <div className="font-semibold tabular-nums">Full day {amt(full)} · Half day {amt(hlf)}</div>
      </div>
    </>
  );
}
