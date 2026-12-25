import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm, DeleteButton } from "@/components/forms";
import TenderForm from "@/components/TenderForm";
import {
  Badge,
  Card,
  Empty,
  Field,
  PageHeader,
  StatCard,
} from "@/components/ui";
import {
  addBidder,
  awardTender,
  convertTender,
  deleteTender,
  removeBidder,
  setTenderStatus,
} from "@/lib/actions/tenders";
import { byId } from "@/lib/db";
import { MEMO_DEFAULTS, memoOfPayment } from "@/lib/tenderMemo";
import { amt, fmtDate, inr, rankBidders } from "@/lib/utils";

export const metadata = { title: "Tender" };
const TONE: Record<string, any> = {
  Won: "green",
  Lost: "red",
  Submitted: "blue",
  Opened: "amber",
  Cancelled: "slate",
  Draft: "slate",
};

function KV({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-xs text-slate-500">{k}</dt>
          <dd className="text-sm font-medium">{v || v === 0 ? v : "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export default async function TenderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  const t = await byId<any>("tenders", Number(id));
  if (!t) notFound();
  if (edit)
    return (
      <>
        <PageHeader title={`Edit ${t.tender_no}`} />
        <Card>
          <TenderForm t={t} />
        </Card>
      </>
    );
  const ranked = rankBidders<any>(t.bidders ?? []);
  const l1 = ranked[0];
  const ours = ranked.find((b) => b.is_ours);
  const secTotal = ranked.reduce((s, b) => s + (b.security_money ?? 0), 0);
  const dq = t.qualification === "Disqualified";
  const closed = t.status === "Won" || t.status === "Lost";
  const memo = memoOfPayment(t.mb_book_amount ?? 0, {
    ...MEMO_DEFAULTS,
    ...(t.memo ?? {}),
  });
  const rateText =
    t.rate_type === "At Par" || !t.rate_type
      ? "At Par"
      : `${t.rate_pct}% ${t.rate_type}`;
  const qualLabel =
    t.qualification === "LOE"
      ? "Qualify"
      : t.qualification === "Disqualified"
        ? "Disqualify"
        : "Pending";

  return (
    <>
      <PageHeader
        title={`${t.tender_no} · ${t.name}`}
        subtitle={[t.department, t.location].filter(Boolean).join(" · ")}
        actions={
          <>
            <Badge tone={TONE[t.status] ?? "slate"}>{t.status}</Badge>
            <Link href={`/tenders/${t.id}?edit=1`} className="btn-ghost">
              Edit
            </Link>
            <Link href="/tenders" className="btn-ghost">
              All tenders
            </Link>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Estimated cost"
          value={inr(t.estimated_cost)}
          sub={`Opening ${fmtDate(t.opening_date)}`}
        />
        <StatCard
          label="L1 (lowest)"
          value={l1 ? inr(l1.quoted_amount) : "—"}
          sub={l1?.bidder_name}
          tone={l1?.is_ours ? "good" : undefined}
        />
        <StatCard
          label="Our position"
          value={ours ? `L${ours.rank} of ${ranked.length}` : "—"}
          sub={ours ? inr(ours.quoted_amount) : "Not entered"}
          tone={ours && ours.rank > 1 ? "warn" : ours ? "good" : undefined}
        />
        <StatCard
          label="Our security money"
          value={inr(t.emd_amount)}
          sub={
            t.emd_amount > 0
              ? `${t.emd_status}${t.emd_mode ? " · " + t.emd_mode : ""}${t.emd_ref ? " · " + t.emd_ref : ""}`
              : "None"
          }
        />
      </div>

      <Card title="Tender details" className="mb-6">
        <div className="space-y-5">
          <KV
            rows={[
              ["Tender agency", t.agency_name],
              ["Agency address", t.agency_address],
              ...(dq
                ? []
                : ([
                    ["Rate", rateText],
                    [
                      "Tender value",
                      t.tender_value ? inr(t.tender_value) : null,
                    ],
                  ] as [string, React.ReactNode][])),
            ]}
          />
          <KV
            rows={[
              ["Result", qualLabel],
              ...(t.qualification === "LOE"
                ? ([
                    ["LOE value", inr(t.loe_value ?? 0)],
                    ["Refund", "Not possible (LOE)"],
                  ] as [string, React.ReactNode][])
                : []),
              ...(dq
                ? ([
                    ["Refund amount", inr(t.refund_amount ?? 0)],
                    [
                      "Refund date",
                      t.refund_date ? fmtDate(t.refund_date) : null,
                    ],
                  ] as [string, React.ReactNode][])
                : []),
            ]}
          />
          {!dq && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4">
                <div className="mb-2 text-sm font-semibold text-amber-900">
                  EMD
                </div>
                <KV
                  rows={[
                    ["Amount", inr(t.emd_amount ?? 0)],
                    ["Mode", t.emd_mode],
                    ["Reference", t.emd_ref],
                    ["Paid on", t.emd_date ? fmtDate(t.emd_date) : null],
                    ["Status", t.emd_amount > 0 ? t.emd_status : null],
                  ]}
                />
              </div>
              {!dq && (
                <div className="rounded-xl border-2 border-sky-300 bg-sky-50/60 p-4">
                  <div className="mb-2 text-sm font-semibold text-sky-900">
                    APG (Additional Performance Security)
                  </div>
                  <KV
                    rows={[
                      [
                        "Amount",
                        inr(
                          t.apg_amount ??
                            t.additional_performance_security ??
                            0,
                        ),
                      ],
                      ["Mode", t.apg_mode],
                      ["Reference", t.apg_ref],
                      ["Paid on", t.apg_date ? fmtDate(t.apg_date) : null],
                      ["Status", (t.apg_amount ?? 0) > 0 ? t.apg_status : null],
                    ]}
                  />
                </div>
              )}
            </div>
          )}
          {!dq && (
            <KV
              rows={[
                ["Work order no.", t.work_order_no],
                [
                  "Work order date",
                  t.work_order_date ? fmtDate(t.work_order_date) : null,
                ],
                ["Start date", t.start_date ? fmtDate(t.start_date) : null],
                ["Expiry date", t.expiry_date ? fmtDate(t.expiry_date) : null],
                ["Payment duration", t.payment_duration],
              ]}
            />
          )}
        </div>
      </Card>

      {!dq && (
        <Card title="Settlement and memo of payment" className="mb-6">
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4">
              <div className="mb-2 text-sm font-semibold text-amber-900">
                Settlement (EMD)
              </div>
              <KV
                rows={[
                  [
                    "Date",
                    (t.emd_settlement_date ?? t.settlement_date)
                      ? fmtDate(t.emd_settlement_date ?? t.settlement_date)
                      : null,
                  ],
                  [
                    "Amount",
                    inr(t.emd_settlement_amount ?? t.settlement_amount ?? 0),
                  ],
                ]}
              />
            </div>
            <div className="rounded-xl border-2 border-sky-300 bg-sky-50/60 p-4">
              <div className="mb-2 text-sm font-semibold text-sky-900">
                Settlement (APG)
              </div>
              <KV
                rows={[
                  [
                    "Date",
                    t.apg_settlement_date
                      ? fmtDate(t.apg_settlement_date)
                      : null,
                  ],
                  ["Amount", inr(t.apg_settlement_amount ?? 0)],
                ]}
              />
            </div>
          </div>
          <div className="mt-4 max-w-xl overflow-x-auto rounded-xl border-2 border-indigo-400 shadow-[0_0_14px_rgba(99,102,241,0.45)]">
            <table className="tbl !text-xs [&_td]:!px-2 [&_td]:!py-1 [&_th]:!px-2 [&_th]:!py-1">
              <thead>
                <tr>
                  <th>Memo of payment</th>
                  <th className="num">Rate</th>
                  <th className="num">Value</th>
                </tr>
              </thead>
              <tbody>
                <tr className="font-semibold">
                  <td>MB Book amount</td>
                  <td className="num text-xs font-normal">base</td>
                  <td className="num">{amt(t.mb_book_amount ?? 0)}</td>
                </tr>
                {memo.rows.map((r) => (
                  <tr key={r.key}>
                    <td>{r.label}</td>
                    <td className="num">({r.pct}%)</td>
                    <td className="num">{amt(r.amount)}</td>
                  </tr>
                ))}
                <tr>
                  <td>S.FEE.</td>
                  <td className="num">—</td>
                  <td className="num">{memo.s_fee ? amt(memo.s_fee) : "—"}</td>
                </tr>
                <tr>
                  <td>ROYALTY</td>
                  <td className="num">—</td>
                  <td className="num">
                    {memo.royalty ? amt(memo.royalty) : "—"}
                  </td>
                </tr>
                <tr>
                  <td>Ext. T. AMT</td>
                  <td className="num">—</td>
                  <td className="num">
                    {t.extension_time_amount
                      ? amt(t.extension_time_amount)
                      : "—"}
                  </td>
                </tr>
                <tr className="font-semibold">
                  <td>By Cheque</td>
                  <td className="num text-xs font-normal">
                    after {amt(memo.deductions)} deductions
                  </td>
                  <td className="num">{amt(memo.byCheque)}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <div className="mb-2 text-sm font-semibold text-slate-700">
              Extension amount withdrawal
            </div>
            <KV
              rows={[
                [
                  "Date",
                  t.extension_withdrawal_date
                    ? fmtDate(t.extension_withdrawal_date)
                    : null,
                ],
                ["Amount", inr(t.extension_withdrawal_amount ?? 0)],
              ]}
            />
          </div>
        </Card>
      )}

      <Card
        title="Bidders ranked by quoted amount"
        className="mb-6"
        pad={false}
      >
        {ranked.length === 0 ? (
          <Empty>No bidders yet. Add the quoted amounts below.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Rank</th>
                  <th>Bidder</th>
                  <th className="num">Quoted amount</th>
                  <th className="num">vs L1</th>
                  <th className="num">vs estimate</th>
                  <th className="num">Security money</th>
                  <th>Ref.</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {ranked.map((b) => (
                  <tr
                    key={b.id}
                    className={b.rank === 1 ? "bg-emerald-50/60" : ""}
                  >
                    <td>
                      <Badge tone={b.rank === 1 ? "green" : "slate"}>
                        L{b.rank}
                      </Badge>
                    </td>
                    <td className="font-medium">
                      {b.bidder_name}
                      {b.is_ours ? <Badge tone="blue"> Us</Badge> : null}
                      {b.note && (
                        <div className="text-xs text-slate-400">{b.note}</div>
                      )}
                    </td>
                    <td className="num font-semibold">
                      {amt(b.quoted_amount)}
                    </td>
                    <td className="num">
                      {b.rank === 1
                        ? "—"
                        : `+${(((b.quoted_amount - l1.quoted_amount) / l1.quoted_amount) * 100).toFixed(2)}%`}
                    </td>
                    <td className="num">
                      {t.estimated_cost > 0
                        ? `${(((b.quoted_amount - t.estimated_cost) / t.estimated_cost) * 100).toFixed(2)}%`
                        : "—"}
                    </td>
                    <td className="num">{amt(b.security_money)}</td>
                    <td>{b.security_ref ?? "—"}</td>
                    <td className="text-right">
                      <RemoveBidder tenderId={t.id} id={b.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={5}>Total security money deposited by bidders</td>
                  <td className="num">{amt(secTotal)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {!closed && (
        <Card title="Add bidder" className="mb-6">
          <ActionForm
            action={addBidder}
            submitLabel="Add bidder"
            resetOnSuccess
          >
            <input type="hidden" name="tender_id" value={t.id} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <Field
                label="Bidder / agency name"
                name="bidder_name"
                required
                className="lg:col-span-2"
              />
              <Field
                label="Quoted amount (₹)"
                name="quoted_amount"
                type="number"
                step="any"
                min={0}
                required
              />
              <Field
                label="Security money (₹)"
                name="security_money"
                type="number"
                step="any"
                min={0}
                defaultValue={0}
              />
              <Field label="Security ref." name="security_ref" />
              <Field label="Note" name="note" />
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                name="is_ours"
                className="h-4 w-4 rounded border-slate-300"
              />{" "}
              This is our own bid
            </label>
          </ActionForm>
        </Card>
      )}

      <Card title="Decision" className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          {!closed && (
            <ActionForm
              action={awardTender}
              submitLabel="Close using L1 ranking"
            >
              <input type="hidden" name="id" value={t.id} />
            </ActionForm>
          )}
          {["Draft", "Submitted", "Opened", "Cancelled"]
            .filter((s) => s !== t.status)
            .map((s) => (
              <ActionForm
                key={s}
                action={setTenderStatus}
                submitLabel={`Mark ${s}`}
                submitClass="btn-ghost"
              >
                <input type="hidden" name="id" value={t.id} />
                <input type="hidden" name="status" value={s} />
              </ActionForm>
            ))}
          {t.status === "Won" &&
            (t.project_id ? (
              <Link href={`/projects/${t.project_id}`} className="btn-primary">
                Open project
              </Link>
            ) : (
              <ActionForm
                action={convertTender}
                submitLabel="Convert to project"
              >
                <input type="hidden" name="id" value={t.id} />
              </ActionForm>
            ))}
        </div>
        {closed && (
          <p className="mt-3 text-sm text-slate-600">
            L1: <b>{t.awarded_to}</b> at {amt(t.awarded_amount)}.
          </p>
        )}
      </Card>

      <div className="mb-6">
        <DeleteButton
          action={deleteTender}
          id={t.id}
          label="Delete this tender"
          message="Delete this tender and its bidders?"
        />
      </div>
    </>
  );
}

function RemoveBidder({ tenderId, id }: { tenderId: number; id: number }) {
  return (
    <ActionForm
      action={removeBidder}
      submitLabel="Remove"
      submitClass="link-danger text-xs"
    >
      <input type="hidden" name="tender_id" value={tenderId} />
      <input type="hidden" name="id" value={id} />
    </ActionForm>
  );
}
