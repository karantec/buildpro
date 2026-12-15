import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Download } from 'lucide-react';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, PageHeader, ProgressBar, SelectField, TextAreaField } from '@/components/ui';
import { copyBoq, deleteBoqItem, importBoq, saveBoqItem } from '@/lib/actions/boq';
import { byId, find } from '@/lib/db';
import { billedQtyByBoq, projectOptions } from '@/lib/queries';
import { UNITS, amt, qtyFmt } from '@/lib/utils';

export const metadata = { title: 'BOQ' };

export default async function BoqPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const { id } = await params;
  const { edit } = await searchParams;
  const pid = Number(id);
  const project = await byId<any>('projects', pid);
  if (!project) notFound();
  const items = (await find<any>('boq_items', { project_id: pid })).sort((a, b) => a.sort - b.sort || a.id - b.id);
  const billed = await billedQtyByBoq(pid);
  const editing = edit ? items.find((i) => i.id === Number(edit)) : undefined;
  const tot = items.reduce(
    (a, i) => ({ mat: a.mat + i.quantity * i.unit_rate, lab: a.lab + i.quantity * i.labour_rate, client: a.client + i.quantity * (i.client_rate > 0 ? i.client_rate : i.unit_rate + i.labour_rate) }),
    { mat: 0, lab: 0, client: 0 },
  );
  const others = (await projectOptions()).filter((p) => p.id !== pid);

  return (
    <>
      <PageHeader
        title="BOQ & Estimate"
        subtitle={`${project.code} · ${project.name}`}
        actions={
          <>
            <a href={`/api/export/boq?project=${pid}`} className="btn-ghost"><Download className="h-4 w-4" /> CSV</a>
            <Link href={`/projects/${pid}`} className="btn-ghost">Back to project</Link>
          </>
        }
      />

      <Card title={editing ? `Edit item ${editing.item_no}` : 'Add BOQ item'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveBoqItem} resetOnSuccess={!editing} submitLabel={editing ? 'Save item' : 'Add item'}
          footer={editing ? <Link href={`/projects/${pid}/boq`} className="btn-ghost">Cancel</Link> : undefined}>
          <input type="hidden" name="project_id" value={pid} />
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Item no." name="item_no" required defaultValue={editing?.item_no} placeholder="1.1" />
            <Field label="Description" name="description" required defaultValue={editing?.description} className="lg:col-span-3" placeholder="PCC 1:4:8 in foundation" />
            <Field label="HSN / SAC" name="hsn_sac" defaultValue={editing?.hsn_sac} placeholder="9954" />
            <SelectField label="Unit" name="unit" options={UNITS.map((u) => ({ value: u, label: u }))} defaultValue={editing?.unit ?? 'Cum'} />
            <Field label="Quantity" name="quantity" type="number" min={0} required defaultValue={editing?.quantity} />
            <Field label="Material rate / unit" name="unit_rate" type="number" min={0} defaultValue={editing?.unit_rate ?? 0} />
            <Field label="Labour rate / unit" name="labour_rate" type="number" min={0} defaultValue={editing?.labour_rate ?? 0} />
            <Field label="Client billing rate" name="client_rate" type="number" min={0} defaultValue={editing?.client_rate ?? 0} hint="Leave 0 to bill at material + labour." className="lg:col-span-2" />
          </div>
        </ActionForm>
      </Card>

      <Card title={`BOQ items (${items.length})`} pad={false}>
        {items.length === 0 ? <Empty>No items yet. Add one above, or bulk import below.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead>
                <tr><th>No.</th><th>Description</th><th>Unit</th><th className="num">Qty</th><th className="num">Material rate</th><th className="num">Labour rate</th><th className="num">Material cost</th><th className="num">Labour cost</th><th className="num">Estimated cost</th><th className="num">Client rate</th><th className="w-32">Billed</th><th /></tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const done = billed.get(i.id) ?? 0;
                  const pct = i.quantity > 0 ? (done / i.quantity) * 100 : 0;
                  return (
                    <tr key={i.id}>
                      <td className="font-medium">{i.item_no}</td>
                      <td className="min-w-56">{i.description}{i.hsn_sac && <span className="ml-2 text-xs text-slate-400">SAC {i.hsn_sac}</span>}</td>
                      <td>{i.unit}</td>
                      <td className="num">{qtyFmt(i.quantity)}</td>
                      <td className="num">{amt(i.unit_rate)}</td>
                      <td className="num">{amt(i.labour_rate)}</td>
                      <td className="num">{amt(i.quantity * i.unit_rate)}</td>
                      <td className="num">{amt(i.quantity * i.labour_rate)}</td>
                      <td className="num font-semibold">{amt(i.quantity * (i.unit_rate + i.labour_rate))}</td>
                      <td className="num">{i.client_rate > 0 ? amt(i.client_rate) : <span className="text-slate-400">{amt(i.unit_rate + i.labour_rate)}</span>}</td>
                      <td><div className="flex items-center gap-2"><ProgressBar pct={pct} over={pct > 100} /><span className="w-9 text-xs tabular-nums text-slate-500">{pct.toFixed(0)}%</span></div></td>
                      <td className="whitespace-nowrap text-right">
                        <Link href={`/projects/${pid}/boq?edit=${i.id}`} className="link mr-3 text-xs">Edit</Link>
                        <DeleteButton action={deleteBoqItem} id={i.id} message={`Delete item ${i.item_no}?`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr><td colSpan={6}>Total</td><td className="num">{amt(tot.mat)}</td><td className="num">{amt(tot.lab)}</td><td className="num">{amt(tot.mat + tot.lab)}</td><td className="num" colSpan={3}>Client value {amt(tot.client)}</td></tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Bulk import from Excel">
          <ActionForm action={importBoq} submitLabel="Import items" resetOnSuccess>
            <input type="hidden" name="project_id" value={pid} />
            <TextAreaField label="Paste rows" name="rows" rows={6} placeholder={'1.1\tExcavation in foundation\tCum\t120\t0\t180\n1.2\tPCC 1:4:8\tCum\t30\t4200\t650'}
              hint="Columns: item no, description, unit, quantity, material rate, labour rate [, client rate, HSN/SAC]. Tab- or comma-separated; a header row is skipped." />
          </ActionForm>
        </Card>
        <Card title="Copy from another project">
          <ActionForm action={copyBoq} submitLabel="Copy items">
            <input type="hidden" name="project_id" value={pid} />
            <SelectField label="Copy BOQ from" name="from_project" options={others.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} placeholder="— Select project —" required />
            <p className="mt-2 text-xs text-slate-400">Items are added to this BOQ; nothing is removed.</p>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
