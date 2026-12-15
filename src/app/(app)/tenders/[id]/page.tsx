import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ActionForm, DeleteButton } from '@/components/forms';
import TenderForm from '@/components/TenderForm';
import { Badge, Card, Empty, Field, PageHeader, StatCard } from '@/components/ui';
import { addBidder, awardTender, convertTender, deleteTender, removeBidder, setTenderStatus } from '@/lib/actions/tenders';
import { byId } from '@/lib/db';
import { amt, fmtDate, inr, rankBidders } from '@/lib/utils';

export const metadata = { title: 'Tender' };
const TONE: Record<string, any> = { Won: 'green', Lost: 'red', Submitted: 'blue', Opened: 'amber', Cancelled: 'slate', Draft: 'slate' };

export default async function TenderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id } = await params;
  const { edit } = await searchParams;
  const t = await byId<any>('tenders', Number(id));
  if (!t) notFound();
  if (edit) return (<><PageHeader title={`Edit ${t.tender_no}`} /><Card><TenderForm t={t} /></Card></>);
  const ranked = rankBidders<any>(t.bidders ?? []);
  const l1 = ranked[0];
  const ours = ranked.find((b) => b.is_ours);
  const secTotal = ranked.reduce((s, b) => s + (b.security_money ?? 0), 0);
  const closed = t.status === 'Won' || t.status === 'Lost';

  return (
    <>
      <PageHeader title={`${t.tender_no} · ${t.name}`} subtitle={[t.department, t.location].filter(Boolean).join(' · ')}
        actions={<><Badge tone={TONE[t.status] ?? 'slate'}>{t.status}</Badge><Link href={`/tenders/${t.id}?edit=1`} className="btn-ghost">Edit</Link><Link href="/tenders" className="btn-ghost">All tenders</Link></>} />
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Estimated cost" value={inr(t.estimated_cost)} sub={`Opening ${fmtDate(t.opening_date)}`} />
        <StatCard label="L1 (lowest)" value={l1 ? inr(l1.quoted_amount) : '—'} sub={l1?.bidder_name} tone={l1?.is_ours ? 'good' : undefined} />
        <StatCard label="Our position" value={ours ? `L${ours.rank} of ${ranked.length}` : '—'} sub={ours ? inr(ours.quoted_amount) : 'Not entered'} tone={ours && ours.rank > 1 ? 'warn' : ours ? 'good' : undefined} />
        <StatCard label="Our security money" value={inr(t.emd_amount)} sub={t.emd_amount > 0 ? `${t.emd_status}${t.emd_mode ? ' · ' + t.emd_mode : ''}${t.emd_ref ? ' · ' + t.emd_ref : ''}` : 'None'} />
      </div>

      <Card title="Bidders ranked by quoted amount" className="mb-6" pad={false}>
        {ranked.length === 0 ? <Empty>No bidders yet. Add the quoted amounts below.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Rank</th><th>Bidder</th><th className="num">Quoted amount</th><th className="num">vs L1</th><th className="num">vs estimate</th><th className="num">Security money</th><th>Ref.</th><th /></tr></thead>
              <tbody>
                {ranked.map((b) => (
                  <tr key={b.id} className={b.rank === 1 ? 'bg-emerald-50/60' : ''}>
                    <td><Badge tone={b.rank === 1 ? 'green' : 'slate'}>L{b.rank}</Badge></td>
                    <td className="font-medium">{b.bidder_name}{b.is_ours ? <Badge tone="blue"> Us</Badge> : null}{b.note && <div className="text-xs text-slate-400">{b.note}</div>}</td>
                    <td className="num font-semibold">{amt(b.quoted_amount)}</td>
                    <td className="num">{b.rank === 1 ? '—' : `+${(((b.quoted_amount - l1.quoted_amount) / l1.quoted_amount) * 100).toFixed(2)}%`}</td>
                    <td className="num">{t.estimated_cost > 0 ? `${(((b.quoted_amount - t.estimated_cost) / t.estimated_cost) * 100).toFixed(2)}%` : '—'}</td>
                    <td className="num">{amt(b.security_money)}</td><td>{b.security_ref ?? '—'}</td>
                    <td className="text-right"><RemoveBidder tenderId={t.id} id={b.id} /></td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><td colSpan={5}>Total security money deposited by bidders</td><td className="num">{amt(secTotal)}</td><td colSpan={2} /></tr></tfoot>
            </table>
          </div>
        )}
      </Card>

      {!closed && (
        <Card title="Add bidder" className="mb-6">
          <ActionForm action={addBidder} submitLabel="Add bidder" resetOnSuccess>
            <input type="hidden" name="tender_id" value={t.id} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <Field label="Bidder / agency name" name="bidder_name" required className="lg:col-span-2" />
              <Field label="Quoted amount (₹)" name="quoted_amount" type="number" step="any" min={0} required />
              <Field label="Security money (₹)" name="security_money" type="number" step="any" min={0} defaultValue={0} />
              <Field label="Security ref." name="security_ref" />
              <Field label="Note" name="note" />
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" name="is_ours" className="h-4 w-4 rounded border-slate-300" /> This is our own bid</label>
          </ActionForm>
        </Card>
      )}

      <Card title="Decision" className="mb-6">
        <div className="flex flex-wrap items-center gap-3">
          {!closed && <ActionForm action={awardTender} submitLabel="Close using L1 ranking"><input type="hidden" name="id" value={t.id} /></ActionForm>}
          {['Draft', 'Submitted', 'Opened', 'Cancelled'].filter((s) => s !== t.status).map((s) => (
            <ActionForm key={s} action={setTenderStatus} submitLabel={`Mark ${s}`} submitClass="btn-ghost"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="status" value={s} /></ActionForm>
          ))}
          {t.status === 'Won' && (t.project_id
            ? <Link href={`/projects/${t.project_id}`} className="btn-primary">Open project</Link>
            : <ActionForm action={convertTender} submitLabel="Convert to project"><input type="hidden" name="id" value={t.id} /></ActionForm>)}
        </div>
        {closed && <p className="mt-3 text-sm text-slate-600">L1: <b>{t.awarded_to}</b> at {amt(t.awarded_amount)}.</p>}
      </Card>

      <div className="mb-6"><DeleteButton action={deleteTender} id={t.id} label="Delete this tender" message="Delete this tender and its bidders?" /></div>
    </>
  );
}

function RemoveBidder({ tenderId, id }: { tenderId: number; id: number }) {
  return (
    <ActionForm action={removeBidder} submitLabel="Remove" submitClass="link-danger text-xs">
      <input type="hidden" name="tender_id" value={tenderId} /><input type="hidden" name="id" value={id} />
    </ActionForm>
  );
}
