import Link from 'next/link';
import InvoiceBuilder from '@/components/InvoiceBuilder';
import { PageHeader } from '@/components/ui';
import { find } from '@/lib/db';
import { billedQtyByBoq, clientLedger, getCompany, nextRaNo } from '@/lib/queries';
import { today } from '@/lib/utils';

export const metadata = { title: 'New bill' };

export default async function NewInvoice({ searchParams }: { searchParams: Promise<{ project?: string }> }) {
  const sp = await searchParams;
  const company = await getCompany();
  const rawProjects = (await find<any>('projects')).filter((p) => p.client_id != null && p.status !== 'Completed').sort((a, b) => a.code.localeCompare(b.code));
  const projects = await Promise.all(rawProjects.map(async (p) => {
    const billed = await billedQtyByBoq(p.id);
    const boq = (await find<any>('boq_items', { project_id: p.id })).sort((a, b) => a.sort - b.sort || a.id - b.id).map((b) => ({
      id: b.id, item_no: b.item_no, description: b.description, unit: b.unit, quantity: b.quantity, prev: billed.get(b.id) ?? 0,
      rate: b.client_rate > 0 ? b.client_rate : b.unit_rate + b.labour_rate,
    }));
    return {
      id: p.id, code: p.code, name: p.name, gst_rate: p.gst_rate, retention_pct: p.retention_pct, tds_pct: p.tds_pct,
      advance_recovery_pct: p.advance_recovery_pct, advance_balance: (await clientLedger(p.id)).advance_balance, next_ra: await nextRaNo(p.id),
      intra: (p.state_code || company.state_code) === company.state_code, boq,
    };
  }));
  return (
    <>
      <PageHeader title="New RA / Tax invoice" subtitle="Pick the work done this period. GST, retention, TDS and advance recovery are calculated for you."
        actions={<Link href="/billing" className="btn-ghost">Cancel</Link>} />
      {projects.length === 0 ? (
        <div className="alert-warn">No billable projects. Create a project, assign a client, and add its BOQ first.</div>
      ) : (
        <InvoiceBuilder projects={projects} initialId={Number(sp.project) || 0} today={today()} />
      )}
    </>
  );
}
