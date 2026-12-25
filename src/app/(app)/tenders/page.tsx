import Link from "next/link";
import { Plus } from "lucide-react";
import {
  Badge,
  Card,
  Empty,
  PageHeader,
  Pill,
  StatCard,
} from "@/components/ui";
import { find } from "@/lib/db";
import { amt, fmtDate, inr, rankBidders } from "@/lib/utils";

export const metadata = { title: "Tenders" };
const FILTERS = [
  "All",
  "Draft",
  "Submitted",
  "Opened",
  "Won",
  "Lost",
  "Cancelled",
];
const TONE: Record<string, any> = {
  Won: "green",
  Lost: "red",
  Submitted: "blue",
  Opened: "amber",
  Cancelled: "slate",
  Draft: "slate",
};

export default async function TendersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status = "All" } = await searchParams;
  const all = (await find<any>("tenders")).sort((a, b) => b.id - a.id);
  const rows = all.filter((t) => status === "All" || t.status === status);
  const held = all
    .filter((t) => ["Paid"].includes(t.emd_status))
    .reduce((s, t) => s + t.emd_amount, 0);
  return (
    <>
      <PageHeader
        title="Tenders"
        subtitle="Track tenders, bidders' quoted amounts (L1 = lowest) and security money."
        actions={
          <Link href="/tenders/new" className="btn-primary">
            <Plus className="h-4 w-4" /> New tender
          </Link>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Tenders" value={String(all.length)} />
        <StatCard
          label="Won"
          value={String(all.filter((t) => t.status === "Won").length)}
        />
        <StatCard
          label="Security money locked"
          value={inr(held)}
          sub="Paid, not yet refunded"
          tone={held > 0 ? "warn" : undefined}
        />
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Pill
            key={f}
            href={f === "All" ? "/tenders" : `/tenders?status=${f}`}
            active={status === f}
          >
            {f}
          </Pill>
        ))}
      </div>
      <Card pad={false}>
        {rows.length === 0 ? (
          <Empty>No tenders here yet.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Tender</th>
                  <th>Agency / department</th>
                  <th>Opening</th>
                  <th className="num">Estimate</th>
                  <th className="num">Security money</th>
                  <th>Our rank</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => {
                  const r = rankBidders<any>(t.bidders ?? []);
                  const ours = r.find((b) => b.is_ours);
                  return (
                    <tr key={t.id}>
                      <td>
                        <Link
                          href={`/tenders/${t.id}`}
                          className="font-semibold hover:underline"
                        >
                          {t.tender_no}
                        </Link>
                        <div className="text-xs text-slate-500">{t.name}</div>
                      </td>
                      <td>{t.agency_name ?? t.department ?? "—"}</td>
                      <td className="whitespace-nowrap">
                        {fmtDate(t.opening_date)}
                      </td>
                      <td className="num">{amt(t.estimated_cost)}</td>
                      <td className="num">
                        {amt(t.emd_amount)}
                        <div className="text-xs text-slate-400">
                          {t.emd_amount > 0 ? t.emd_status : ""}
                        </div>
                      </td>
                      <td>
                        {ours ? (
                          <Badge tone={ours.rank === 1 ? "green" : "slate"}>
                            L{ours.rank} of {r.length}
                          </Badge>
                        ) : (
                          <span className="text-slate-400">
                            {r.length ? `${r.length} bidders` : "—"}
                          </span>
                        )}
                      </td>
                      <td>
                        <Badge tone={TONE[t.status] ?? "slate"}>
                          {t.status}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
