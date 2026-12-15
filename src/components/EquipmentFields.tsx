'use client';

import { useState } from 'react';
import { EQUIPMENT_TYPES, amt, calcEquipment, fmtHours } from '@/lib/utils';

type E = { equipment?: string; start_at?: string; end_at?: string | null; rate_basis?: 'HOUR' | 'DAY'; rate?: number; idle_hours?: number; gst_rate?: number };

/** Machine-hire inputs with a live bill: hours (minus idle) or days × rate + GST. */
export function EquipmentFields({ init, nowStr }: { init?: E; nowStr: string }) {
  const [start, setStart] = useState(init?.start_at ?? nowStr);
  const [end, setEnd] = useState(init?.end_at ?? '');
  const [basis, setBasis] = useState<'HOUR' | 'DAY'>(init?.rate_basis ?? 'HOUR');
  const [rate, setRate] = useState(String(init?.rate ?? ''));
  const [idle, setIdle] = useState(String(init?.idle_hours ?? 0));
  const [gst, setGst] = useState(String(init?.gst_rate ?? 0));
  const c = calcEquipment(start, end || null, basis, Number(rate) || 0, Number(idle) || 0, Number(gst) || 0);
  return (
    <>
      <div>
        <label className="label" htmlFor="equipment">Machine</label>
        <input id="equipment" name="equipment" list="eq-types" required defaultValue={init?.equipment ?? 'JCB'} className="input" />
        <datalist id="eq-types">{EQUIPMENT_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
      </div>
      <div>
        <label className="label" htmlFor="start_at">Start (date & time)</label>
        <input id="start_at" name="start_at" type="datetime-local" required value={start} onChange={(e) => setStart(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="end_at">End (blank = still running)</label>
        <input id="end_at" name="end_at" type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="rate_basis">Rate per</label>
        <select id="rate_basis" name="rate_basis" value={basis} onChange={(e) => setBasis(e.target.value as 'HOUR' | 'DAY')} className="input">
          <option value="HOUR">Hour</option><option value="DAY">Day</option>
        </select>
      </div>
      <div>
        <label className="label" htmlFor="rate">Rate (₹)</label>
        <input id="rate" name="rate" type="number" step="any" min={0} required value={rate} onChange={(e) => setRate(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="idle_hours">Idle / breakdown hours</label>
        <input id="idle_hours" name="idle_hours" type="number" step="any" min={0} value={idle} onChange={(e) => setIdle(e.target.value)} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="gst_rate">GST %</label>
        <select id="gst_rate" name="gst_rate" value={gst} onChange={(e) => setGst(e.target.value)} className="input">
          {[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}%</option>)}
        </select>
      </div>
      <div className="rounded-lg bg-amber-50 px-3 py-2 text-sm sm:col-span-2 lg:col-span-2">
        <div className="text-xs uppercase tracking-wide text-slate-500">Bill preview</div>
        {end && c.total > 0 ? (
          <div className="font-semibold tabular-nums">
            {basis === 'HOUR' ? fmtHours(c.hours) : `${c.qty} day${c.qty === 1 ? '' : 's'}`} × {amt(Number(rate) || 0)} = {amt(c.amount)} + GST {amt(c.gst)} = <span className="text-amber-700">{amt(c.total)}</span>
          </div>
        ) : <div className="text-slate-500">Enter an end time to see the bill.</div>}
      </div>
    </>
  );
}
