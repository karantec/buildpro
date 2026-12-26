"use client";

import { useState } from "react";
import {
  MEMO_DEFAULTS,
  PAYMENT_DURATIONS,
  RATE_TYPES,
  memoOfPayment,
  tenderValue,
} from "@/lib/tenderMemo";
import { PAYMENT_MODES, inr } from "@/lib/utils";

const inp =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-500 focus:outline-none";
const n = (v: string) => Number(v) || 0;

function F({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}
const H = ({ children }: { children: React.ReactNode }) => (
  <h3 className="mb-3 mt-6 text-sm font-semibold text-slate-700">{children}</h3>
);

// Qualification dropdown: the box is coloured to match the chosen result.
const QUAL = [
  {
    value: "Pending",
    label: "Pending",
    cls: "border-slate-400 bg-slate-50 text-slate-700",
  },
  {
    value: "LOE",
    label: "Qualify",
    cls: "border-emerald-500 bg-emerald-50 text-emerald-800",
  },
  {
    value: "Disqualified",
    label: "Disqualify",
    cls: "border-red-500 bg-red-50 text-red-800",
  },
] as const;

/** Same layout for EMD and APG; only the colour differs so the two are easy to tell apart. */
function MoneyCard({
  tone,
  title,
  sub,
  p,
  t,
  amountDefault,
}: {
  tone: "emd" | "apg";
  title: string;
  sub: string;
  p: string;
  t?: any;
  amountDefault: number;
}) {
  const c =
    tone === "emd"
      ? {
          box: "border-amber-300 bg-amber-50/60",
          chip: "bg-amber-500 text-white",
          ttl: "text-amber-900",
        }
      : {
          box: "border-sky-300 bg-sky-50/60",
          chip: "bg-sky-600 text-white",
          ttl: "text-sky-900",
        };
  return (
    <div className={`rounded-xl border-2 p-4 ${c.box}`}>
      <div className="mb-3 flex items-center gap-2">
        <span className={`rounded-md px-2 py-0.5 text-xs font-bold ${c.chip}`}>
          {p.toUpperCase()}
        </span>
        <span className={`text-sm font-semibold ${c.ttl}`}>{title}</span>
        <span className="text-xs text-slate-500">{sub}</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <F label={`${p.toUpperCase()} amount (₹)`}>
          <input
            name={`${p}_amount`}
            type="number"
            min={0}
            step="any"
            className={inp}
            defaultValue={amountDefault}
          />
        </F>
        <F label={`${p.toUpperCase()} mode`}>
          <select
            name={`${p}_mode`}
            className={inp}
            defaultValue={t?.[`${p}_mode`] ?? ""}
          >
            <option value="">—</option>
            {PAYMENT_MODES.map((x: string) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </F>
        <F label={`${p.toUpperCase()} reference (DD / UTR / BG no.)`}>
          <input
            name={`${p}_ref`}
            className={inp}
            defaultValue={t?.[`${p}_ref`] ?? ""}
          />
        </F>
        <F label={`${p.toUpperCase()} paid on`}>
          <input
            name={`${p}_date`}
            type="date"
            className={inp}
            defaultValue={t?.[`${p}_date`] ?? ""}
          />
        </F>
        <F label={`${p.toUpperCase()} status`}>
          <select
            name={`${p}_status`}
            className={inp}
            defaultValue={
              t?.[`${p}_status`] &&
              !["None", "Refunded"].includes(t[`${p}_status`])
                ? t[`${p}_status`]
                : "Paid"
            }
          >
            {["Paid", "Adjusted", "Forfeited"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </F>
      </div>
    </div>
  );
}

export default function TenderExtra({ t }: { t?: any }) {
  const [est, setEst] = useState(String(t?.estimated_cost ?? 0));
  const [rateType, setRateType] = useState<string>(t?.rate_type ?? "At Par");
  const [ratePct, setRatePct] = useState(String(t?.rate_pct ?? 0));
  const [qual, setQual] = useState<string>(t?.qualification ?? "Pending");
  const [mb, setMb] = useState(String(t?.mb_book_amount ?? 0));
  const m0 = { ...MEMO_DEFAULTS, ...(t?.memo ?? {}) };
  const [memo, setMemo] = useState({
    sd_pct: String(m0.sd_pct),
    it_pct: String(m0.it_pct),
    cgst_pct: String(m0.cgst_pct),
    sgst_pct: String(m0.sgst_pct),
    cess_pct: String(m0.cess_pct),
    s_fee: String(m0.s_fee),
    royalty: String(m0.royalty),
  });
  const setM =
    (k: keyof typeof memo) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setMemo((s) => ({ ...s, [k]: e.target.value }));
  const [ext, setExt] = useState(String(t?.extension_time_amount ?? 0));

  const [extWd, setExtWd] = useState(
    String(t?.extension_withdrawal_amount ?? 0),
  );

  const dq = qual === "Disqualified";
  const value = tenderValue(n(est), rateType, n(ratePct));
  const calc = memoOfPayment(n(mb), {
    sd_pct: n(memo.sd_pct),
    it_pct: n(memo.it_pct),
    cgst_pct: n(memo.cgst_pct),
    sgst_pct: n(memo.sgst_pct),
    cess_pct: n(memo.cess_pct),
    s_fee: n(memo.s_fee),
    royalty: n(memo.royalty),
  });

  return (
    <>
      <H>Qualification</H>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="Qualify / Disqualify">
          <select
            name="qualification"
            className={`${inp} font-semibold ${QUAL.find((q) => q.value === qual)?.cls ?? ""}`}
            value={qual}
            onChange={(e) => setQual(e.target.value)}
          >
            {QUAL.map((q) => (
              <option key={q.value} value={q.value}>
                {q.label}
              </option>
            ))}
          </select>
        </F>
      </div>
      {qual === "LOE" && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <F label="LOE value (₹)">
            <input
              name="loe_value"
              type="number"
              min={0}
              step="any"
              required
              className={inp}
              defaultValue={t?.loe_value ?? 0}
            />
          </F>
          <p className="self-end pb-2 text-xs text-emerald-700 sm:col-span-2">
            Qualified with LOE: refund of the security money is not possible.
          </p>
        </div>
      )}
      {dq && (
        <div className="mt-3 rounded-xl border-2 border-red-200 bg-red-50/60 p-4">
          <p className="mb-3 text-xs text-red-700">
            Disqualified: the security money can be refunded. Enter the refund
            amount and date.
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Refund amount (₹)">
              <input
                name="refund_amount"
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={t?.refund_amount ?? 0}
              />
            </F>
            <F label="Refund date">
              <input
                name="refund_date"
                type="date"
                className={inp}
                defaultValue={t?.refund_date ?? ""}
              />
            </F>
          </div>
        </div>
      )}

      {!dq && (
        <>
          <H>Rate and estimated cost</H>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Estimated cost (₹)">
              <input
                name="estimated_cost"
                type="number"
                min={0}
                step="any"
                className={inp}
                value={est}
                onChange={(e) => setEst(e.target.value)}
              />
            </F>
            <F label="Rate">
              <select
                name="rate_type"
                className={inp}
                value={rateType}
                onChange={(e) => setRateType(e.target.value)}
              >
                {RATE_TYPES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </F>
            <F label="Percentage value (%)">
              <input
                name="rate_pct"
                type="number"
                min={0}
                step="any"
                className={inp}
                disabled={rateType === "At Par"}
                value={rateType === "At Par" ? "0" : ratePct}
                onChange={(e) => setRatePct(e.target.value)}
              />
            </F>
            <div className="rounded-lg bg-slate-50 px-3 py-2">
              <div className="text-xs text-slate-500">
                Tender value (
                {rateType === "At Par"
                  ? "at par"
                  : `${ratePct || 0}% ${rateType.toLowerCase()}`}
                )
              </div>
              <div className="text-base font-semibold">{inr(value)}</div>
            </div>
          </div>

          <H>EMD and APG</H>
          <div className={`grid gap-4 ${dq ? "" : "lg:grid-cols-2"}`}>
            <MoneyCard
              tone="emd"
              title="Earnest Money Deposit"
              sub="(security money)"
              p="emd"
              t={t}
              amountDefault={t?.emd_amount ?? 0}
            />
            {!dq && (
              <MoneyCard
                tone="apg"
                title="Additional Performance Security"
                sub="(APG)"
                p="apg"
                t={t}
                amountDefault={
                  t?.apg_amount ?? t?.additional_performance_security ?? 0
                }
              />
            )}
          </div>

          <H>Work order</H>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Work order no.">
              <input
                name="work_order_no"
                className={inp}
                defaultValue={t?.work_order_no ?? ""}
              />
            </F>
            <F label="Work order date">
              <input
                name="work_order_date"
                type="date"
                className={inp}
                defaultValue={t?.work_order_date ?? ""}
              />
            </F>
            <F label="Start date">
              <input
                name="start_date"
                type="date"
                className={inp}
                defaultValue={t?.start_date ?? ""}
              />
            </F>
            <F label="Expiry date">
              <input
                name="expiry_date"
                type="date"
                className={inp}
                defaultValue={t?.expiry_date ?? ""}
              />
            </F>
            <F label="Payment duration">
              <select
                name="payment_duration"
                className={inp}
                defaultValue={t?.payment_duration ?? ""}
              >
                <option value="">—</option>
                {PAYMENT_DURATIONS.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </F>
          </div>

          <H>Settlement</H>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4">
              <div className="mb-3 text-sm font-semibold text-amber-900">
                Settlement (EMD)
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <F label="Settlement date (EMD)">
                  <input
                    name="emd_settlement_date"
                    type="date"
                    className={inp}
                    defaultValue={
                      t?.emd_settlement_date ?? t?.settlement_date ?? ""
                    }
                  />
                </F>
                <F label="Settlement amount (EMD) (₹)">
                  <input
                    name="emd_settlement_amount"
                    type="number"
                    min={0}
                    step="any"
                    className={inp}
                    defaultValue={
                      t?.emd_settlement_amount ?? t?.settlement_amount ?? 0
                    }
                  />
                </F>
              </div>
            </div>
            <div className="rounded-xl border-2 border-sky-300 bg-sky-50/60 p-4">
              <div className="mb-3 text-sm font-semibold text-sky-900">
                Settlement (APG)
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <F label="Settlement date (APG)">
                  <input
                    name="apg_settlement_date"
                    type="date"
                    className={inp}
                    defaultValue={t?.apg_settlement_date ?? ""}
                  />
                </F>
                <F label="Settlement amount (APG) (₹)">
                  <input
                    name="apg_settlement_amount"
                    type="number"
                    min={0}
                    step="any"
                    className={inp}
                    defaultValue={t?.apg_settlement_amount ?? 0}
                  />
                </F>
              </div>
            </div>
          </div>

          <H>
            Memo of payment{" "}
            <span className="font-normal text-slate-500">
              (on MB Book amount)
            </span>
          </H>
          <div className="max-w-2xl overflow-x-auto rounded-xl border-2 border-indigo-400 shadow-[0_0_14px_rgba(99,102,241,0.45)]">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-2 py-1">Memo of payment</th>
                  <th className="px-2 py-1">Rate</th>
                  <th className="px-2 py-1 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-slate-50 font-semibold">
                  <td className="px-2 py-1">MB Book amount (₹)</td>
                  <td className="px-2 py-1 text-xs font-normal text-slate-500">
                    base for the deductions below
                  </td>
                  <td className="px-2 py-1 text-right">
                    <input
                      name="mb_book_amount"
                      type="number"
                      min={0}
                      step="any"
                      className={`${inp} !w-32 !py-0.5 !text-xs text-right`}
                      value={mb}
                      onChange={(e) => setMb(e.target.value)}
                    />
                  </td>
                </tr>
                {calc.rows.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100">
                    <td className="px-2 py-1">{r.label}</td>
                    <td className="px-2 py-1">
                      <div className="flex items-center gap-1">
                        (
                        <input
                          name={`memo_${r.key}`}
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          className={`${inp} !w-16 !py-0.5 !text-xs`}
                          value={memo[r.key]}
                          onChange={setM(r.key)}
                        />
                        %)
                      </div>
                    </td>
                    <td className="px-2 py-1 text-right">{inr(r.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-slate-100">
                  <td className="px-2 py-1">S.FEE.</td>
                  <td className="px-2 py-1 text-slate-400">—</td>
                  <td className="px-2 py-1 text-right">
                    <input
                      name="memo_s_fee"
                      type="number"
                      min={0}
                      step="any"
                      className={`${inp} !w-32 !py-0.5 !text-xs text-right`}
                      value={memo.s_fee}
                      onChange={setM("s_fee")}
                    />
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-2 py-1">ROYALTY</td>
                  <td className="px-2 py-1 text-slate-400">—</td>
                  <td className="px-2 py-1 text-right">
                    <input
                      name="memo_royalty"
                      type="number"
                      min={0}
                      step="any"
                      className={`${inp} !w-32 !py-0.5 !text-xs text-right`}
                      value={memo.royalty}
                      onChange={setM("royalty")}
                    />
                  </td>
                </tr>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td className="px-2 py-1">By Cheque</td>
                  <td className="px-2 py-1 text-xs font-normal text-slate-500">
                    MB amount − deductions ({inr(calc.deductions)})
                  </td>
                  <td
                    className={`px-2 py-1 text-right ${calc.byCheque < 0 ? "text-red-600" : ""}`}
                  >
                    {inr(calc.byCheque)}
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-2 py-1">Ext. T. AMT</td>
                  <td className="px-2 py-1 text-slate-400">—</td>
                  <td className="px-2 py-1 text-right">
                    <input
                      name="extension_time_amount"
                      type="number"
                      min={0}
                      step="any"
                      className={`${inp} !w-32 !py-0.5 !text-xs text-right`}
                      value={ext}
                      onChange={(e) => setExt(e.target.value)}
                    />
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-2 py-1">Ext. T. withdrawal</td>
                  <td className="px-2 py-1">
                    <input
                      name="extension_withdrawal_date"
                      type="date"
                      aria-label="Withdrawal date"
                      className={`${inp} !w-36 !py-0.5 !text-xs`}
                      defaultValue={t?.extension_withdrawal_date ?? ""}
                    />
                  </td>
                  <td className="px-2 py-1 text-right">
                    <input
                      name="extension_withdrawal_amount"
                      type="number"
                      min={0}
                      step="any"
                      aria-label="Withdrawal amount"
                      className={`${inp} !w-32 !py-0.5 !text-xs text-right`}
                      value={extWd}
                      onChange={(e) => setExtWd(e.target.value)}
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4">
            <F label="Notes">
              <textarea
                name="notes"
                rows={2}
                className={inp}
                defaultValue={t?.notes ?? ""}
              />
            </F>
          </div>
        </>
      )}
    </>
  );
}
