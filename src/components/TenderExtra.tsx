"use client";

import { useState } from "react";
import {
  MEMO_DEFAULTS,
  PAYMENT_DURATIONS,
  QUALIFICATIONS,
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
      <H>Tender agency</H>
      <div className="grid gap-4 sm:grid-cols-2">
        <F label=" agency name">
          <input
            name="agency_name"
            className={inp}
            defaultValue={t?.agency_name ?? ""}
          />
        </F>
        <F label=" agency address">
          <textarea
            name="agency_address"
            rows={2}
            className={inp}
            defaultValue={t?.agency_address ?? ""}
          />
        </F>
      </div>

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

      <H>Security money, agreement and performance security</H>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="EMD / security money (₹)">
          <input
            name="emd_amount"
            type="number"
            min={0}
            step="any"
            className={inp}
            defaultValue={t?.emd_amount ?? 0}
          />
        </F>
        <F label="EMD mode">
          <select
            name="emd_mode"
            className={inp}
            defaultValue={t?.emd_mode ?? ""}
          >
            <option value="">—</option>
            {PAYMENT_MODES.map((x: string) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </F>
        <F label="EMD reference (DD / UTR / BG no.)">
          <input
            name="emd_ref"
            className={inp}
            defaultValue={t?.emd_ref ?? ""}
          />
        </F>
        <F label="EMD paid on">
          <input
            name="emd_date"
            type="date"
            className={inp}
            defaultValue={t?.emd_date ?? ""}
          />
        </F>
        {!dq && (
          <F label="EMD status">
            <select
              name="emd_status"
              className={inp}
              defaultValue={
                t?.emd_status &&
                t.emd_status !== "None" &&
                t.emd_status !== "Refunded"
                  ? t.emd_status
                  : "Paid"
              }
            >
              {["Paid", "Adjusted", "Forfeited"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </F>
        )}
        {!dq && (
          <>
            <F label="Agreement amount (₹)">
              <input
                name="agreement_amount"
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={t?.agreement_amount ?? 0}
              />
            </F>
            <F label="Additional performance security (₹)">
              <input
                name="additional_performance_security"
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={t?.additional_performance_security ?? 0}
              />
            </F>
          </>
        )}
      </div>

      <H>Qualification</H>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <F label="Result">
          <select
            name="qualification"
            className={inp}
            value={qual}
            onChange={(e) => setQual(e.target.value)}
          >
            {QUALIFICATIONS.map((q) => (
              <option key={q.value} value={q.value}>
                {q.label}
              </option>
            ))}
          </select>
        </F>
        {qual === "LOE" && (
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
        )}
        {qual === "Disqualified" && (
          <>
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
          </>
        )}
      </div>
      {qual === "LOE" && (
        <p className="mt-2 text-xs text-amber-700">
          Qualified with LOE: refund of the security money is not possible.
        </p>
      )}
      {qual === "Disqualified" && (
        <p className="mt-2 text-xs text-slate-500">
          Disqualified: the security money can be refunded. Enter the refund
          amount and date.
        </p>
      )}

      {!dq && (
        <>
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
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Settlement date">
              <input
                name="settlement_date"
                type="date"
                className={inp}
                defaultValue={t?.settlement_date ?? ""}
              />
            </F>
            <F label="Settlement amount (₹)">
              <input
                name="settlement_amount"
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={t?.settlement_amount ?? 0}
              />
            </F>
            <F label="MB Book amount (₹)">
              <input
                name="mb_book_amount"
                type="number"
                min={0}
                step="any"
                className={inp}
                value={mb}
                onChange={(e) => setMb(e.target.value)}
              />
            </F>
          </div>

          <H>
            Memo of payment{" "}
            <span className="font-normal text-slate-500">
              (on MB Book amount)
            </span>
          </H>
          <div className="overflow-x-auto rounded-lg border border-slate-200">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-2">Memo of payment</th>
                  <th className="px-3 py-2">Rate</th>
                  <th className="px-3 py-2 text-right">Value</th>
                </tr>
              </thead>
              <tbody>
                {calc.rows.map((r) => (
                  <tr key={r.key} className="border-t border-slate-100">
                    <td className="px-3 py-2">{r.label}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        (
                        <input
                          name={`memo_${r.key}`}
                          type="number"
                          min={0}
                          max={100}
                          step="any"
                          className={`${inp} !w-20 !py-1`}
                          value={memo[r.key]}
                          onChange={setM(r.key)}
                        />
                        %)
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">{inr(r.amount)}</td>
                  </tr>
                ))}
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2">S.FEE.</td>
                  <td className="px-3 py-2 text-slate-400">—</td>
                  <td className="px-3 py-2 text-right">
                    <input
                      name="memo_s_fee"
                      type="number"
                      min={0}
                      step="any"
                      className={`${inp} !w-32 !py-1 text-right`}
                      value={memo.s_fee}
                      onChange={setM("s_fee")}
                    />
                  </td>
                </tr>
                <tr className="border-t border-slate-100">
                  <td className="px-3 py-2">ROYALTY</td>
                  <td className="px-3 py-2 text-slate-400">—</td>
                  <td className="px-3 py-2 text-right">
                    <input
                      name="memo_royalty"
                      type="number"
                      min={0}
                      step="any"
                      className={`${inp} !w-32 !py-1 text-right`}
                      value={memo.royalty}
                      onChange={setM("royalty")}
                    />
                  </td>
                </tr>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold">
                  <td className="px-3 py-2">By Cheque</td>
                  <td className="px-3 py-2 text-xs font-normal text-slate-500">
                    MB amount − deductions ({inr(calc.deductions)})
                  </td>
                  <td
                    className={`px-3 py-2 text-right ${calc.byCheque < 0 ? "text-red-600" : ""}`}
                  >
                    {inr(calc.byCheque)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <F label="Extension time amount (₹)">
              <input
                name="extension_time_amount"
                type="number"
                min={0}
                step="any"
                className={inp}
                defaultValue={t?.extension_time_amount ?? 0}
              />
            </F>
            <F label="Withdrawal date">
              <input
                name="withdrawal_date"
                type="date"
                className={inp}
                defaultValue={t?.withdrawal_date ?? ""}
              />
            </F>
          </div>
        </>
      )}
    </>
  );
}
