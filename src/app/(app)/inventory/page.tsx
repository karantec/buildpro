import Link from 'next/link';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Badge, Card, Empty, Field, FilterBar, PageHeader, Pill, SelectField } from '@/components/ui';
import { PurchaseFields } from '@/components/RateCalc';
import { deleteMove, purchaseStock, recordMove } from '@/lib/actions/inventory';
import { find } from '@/lib/db';
import { materialList, projectOptions, stockBalances, vendorOptions } from '@/lib/queries';
import { amt, fmtDate, qtyFmt, today } from '@/lib/utils';

export const metadata = { title: 'Material Inventory' };

const TYPE_LABEL: Record<string, [string, 'green' | 'blue' | 'amber' | 'red' | 'slate']> = {
  RECEIPT: ['Received', 'green'], ISSUE_OUT: ['Issued out', 'blue'], ISSUE_IN: ['Issued in', 'blue'],
  CONSUMED: ['Consumed', 'amber'], RETURN_OUT: ['Returned out', 'slate'], RETURN_IN: ['Returned in', 'slate'],
};

export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ project?: string; material?: string }> }) {
  const sp = await searchParams;
  const projectId = sp.project ? Number(sp.project) : null;
  const materialId = sp.material ? Number(sp.material) : null;
  const mats = await materialList();
  const projects = await projectOptions();
  const vendors = await vendorOptions();
  const bal = await stockBalances();
  const matMap = new Map(mats.map((m) => [m.id, m]));
  const projMap = new Map(projects.map((p) => [p.id, p]));
  const sites = projects.filter((p) => bal.some((b) => b.project_id === p.id && b.qty > 0) || p.id === projectId);

  const filt: any = {};
  if (projectId) filt.project_id = projectId;
  if (materialId) filt.material_id = materialId;
  const docs = await find<any>('documents', { ref_type: 'stock_move' });
  const moves = (await find<any>('stock_moves', filt)).sort((x, y) => y.move_date.localeCompare(x.move_date) || y.id - x.id).slice(0, 60)
    .map((m) => ({ ...m, material: matMap.get(m.material_id)?.name, unit: matMap.get(m.material_id)?.unit, project_code: m.project_id ? projMap.get(m.project_id)?.code : null, docs: docs.filter((d) => d.ref_id === m.id) }));

  const qty = (m: number, p: number | null) => bal.find((b) => b.material_id === m && b.project_id === p)?.qty ?? 0;
  const totalValue = bal.filter((b) => b.qty > 0).reduce((s, b) => s + b.value, 0);

  return (
    <>
      <PageHeader
        title="Material Inventory"
        subtitle={`Stock value on hand ${amt(totalValue)} · moving-average valuation`}
        actions={<Link href="/inventory/materials" className="btn-ghost">Manage materials</Link>}
      />

      <Card title="Purchase stock (with total amount)" className="mb-6">
        <ActionForm action={purchaseStock} submitLabel="Record purchase" resetOnSuccess>
          <PurchaseFields materials={mats} projects={projects} vendors={vendors.map((v) => v.name)} today={today()} defaultProject={projectId ?? undefined} />
          <p className="mt-3 text-xs text-slate-400">Total = quantity × rate + GST. You can type the total and the rate is worked out for you. Stock bought on a vendor bill is received automatically.</p>
        </ActionForm>
      </Card>

      <Card title="Issue / consume / return" className="mb-6">
        <ActionForm action={recordMove} submitLabel="Record" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <SelectField label="Type" name="type" required options={[
              { value: 'ISSUE', label: 'Issue store → site' },
              { value: 'CONSUME', label: 'Consumed at site' }, { value: 'RETURN', label: 'Return site → store' },
            ]} />
            <SelectField label="Material" name="material_id" required placeholder="— Select —" options={mats.map((m) => ({ value: m.id, label: `${m.name} (${m.unit})` }))} className="lg:col-span-2" />
            <SelectField label="Site" name="project_id" placeholder="Central store" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))}
              hint="Required for issue / consume / return." className="lg:col-span-2" />
            <Field label="Date" name="move_date" type="date" required defaultValue={today()} />
            <Field label="Quantity" name="qty" type="number" min={0} required />
            <Field label="Note" name="note" className="lg:col-span-4" placeholder="Challan no., vehicle, remarks…" />
          </div>
        </ActionForm>
      </Card>

      <Card title="Current stock" className="mb-6" pad={false}>
        {mats.length === 0 ? <Empty>Add materials first.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Material</th><th className="num">Central store</th>
                  {sites.map((s) => <th key={s.id} className="num"><Link href={`/inventory?project=${s.id}`} className="hover:underline">{s.code}</Link></th>)}
                  <th className="num">Total</th><th className="num">Min.</th>
                </tr>
              </thead>
              <tbody>
                {mats.map((m) => {
                  const store = qty(m.id, null);
                  const total = bal.filter((b) => b.material_id === m.id).reduce((s, b) => s + b.qty, 0);
                  const low = m.min_stock > 0 && store < m.min_stock;
                  return (
                    <tr key={m.id}>
                      <td className="font-medium"><Link href={`/inventory?material=${m.id}`} className="hover:underline">{m.name}</Link><span className="ml-1 text-xs text-slate-400">{m.unit}</span></td>
                      <td className={`num ${low ? 'font-semibold text-red-600' : ''}`}>{qtyFmt(store)}{low && <Badge tone="red"> low</Badge>}</td>
                      {sites.map((s) => <td key={s.id} className="num">{qty(m.id, s.id) ? qtyFmt(qty(m.id, s.id)) : <span className="text-slate-300">–</span>}</td>)}
                      <td className="num font-semibold">{qtyFmt(total)}</td>
                      <td className="num text-slate-400">{m.min_stock ? qtyFmt(m.min_stock) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Movement history" pad={false}>
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          <Pill href="/inventory" active={!projectId && !materialId}>All</Pill>
          {projectId && <Pill href={`/inventory?project=${projectId}`} active>Site {projMap.get(projectId)?.code}</Pill>}
          {materialId && <Pill href={`/inventory?material=${materialId}`} active>{matMap.get(materialId)?.name}</Pill>}
          <span className="ml-auto text-xs text-slate-400">Latest 60 entries</span>
        </div>
        {moves.length === 0 ? <Empty>No movements recorded.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Date</th><th>Material</th><th>Location</th><th>Type</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">Total amount</th><th>Vendor / note</th><th /></tr></thead>
              <tbody>
                {moves.map((m) => {
                  const [label, tone] = TYPE_LABEL[m.type] ?? [m.type, 'slate' as const];
                  return (
                    <tr key={m.id}>
                      <td className="whitespace-nowrap">{fmtDate(m.move_date)}</td>
                      <td className="font-medium">{m.material}</td>
                      <td>{m.project_code ?? 'Central store'}</td>
                      <td><Badge tone={tone}>{label}</Badge></td>
                      <td className={`num ${m.qty < 0 ? 'text-red-600' : ''}`}>{m.qty > 0 ? '+' : ''}{qtyFmt(m.qty)} {m.unit}</td>
                      <td className="num">{amt(m.rate)}</td>
                      <td className="num">{amt(m.total_amount ?? Math.abs(m.qty) * m.rate)}</td>
                      <td className="max-w-56 text-slate-500">{m.vendor_name && <span className="font-medium text-slate-700">{m.vendor_name} </span>}<span className="truncate">{m.note}</span>{m.docs.map((d: any) => <a key={d.id} href={`/api/files/${d.id}`} target="_blank" className="link ml-2 text-xs">{d.kind === 'GST_BILL' ? 'GST bill' : 'Challan'}</a>)}</td>
                      <td className="text-right">{m.ref_type !== 'bill' && <DeleteButton action={deleteMove} id={m.id} />}</td>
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
