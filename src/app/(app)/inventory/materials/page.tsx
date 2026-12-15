import Link from 'next/link';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, PageHeader, SelectField } from '@/components/ui';
import { deleteMaterial, saveMaterial } from '@/lib/actions/masters';
import { MaterialRateFields } from '@/components/RateCalc';
import { materialList } from '@/lib/queries';
import { UNITS, amt, qtyFmt } from '@/lib/utils';

export const metadata = { title: 'Materials' };
const CATS = ['Cement', 'Steel', 'Aggregates', 'Bricks', 'Timber', 'Electrical', 'Plumbing', 'Paint', 'Hardware', 'General'];

export default async function MaterialsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const rows = await materialList();
  const editing = edit ? rows.find((r) => r.id === Number(edit)) : undefined;
  return (
    <>
      <PageHeader title="Materials" subtitle="Items you stock and issue to sites." actions={<Link href="/inventory" className="btn-ghost">Back to inventory</Link>} />
      <Card title={editing ? `Edit ${editing.name}` : 'Add material'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveMaterial} resetOnSuccess={!editing} submitLabel={editing ? 'Save changes' : 'Add material'}
          footer={editing ? <Link href="/inventory/materials" className="btn-ghost">Cancel</Link> : undefined}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            <Field label="Material name" name="name" required defaultValue={editing?.name} className="lg:col-span-2" />
            <SelectField label="Category" name="category" options={CATS.map((c) => ({ value: c, label: c }))} defaultValue={editing?.category ?? 'General'} />
            <SelectField label="Unit" name="unit" options={UNITS.map((u) => ({ value: u, label: u }))} defaultValue={editing?.unit ?? 'Nos'} />
            <Field label="HSN code" name="hsn" defaultValue={editing?.hsn} />
            <MaterialRateFields key={editing?.id ?? 'new'} rate={editing?.rate} gst={editing?.gst_rate} />
            <Field label="Minimum stock (store)" name="min_stock" type="number" min={0} defaultValue={editing?.min_stock ?? 0} hint="Alerts when the central store falls below this." className="lg:col-span-2" />
          </div>
        </ActionForm>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No materials yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Material</th><th>Category</th><th>Unit</th><th>HSN</th><th className="num">Rate</th><th className="num">GST</th><th className="num">Total rate</th><th className="num">Min. stock</th><th /></tr></thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td className="font-medium">{m.name}</td><td>{m.category}</td><td>{m.unit}</td><td>{m.hsn ?? '—'}</td>
                    <td className="num">{amt(m.rate)}</td><td className="num">{m.gst_rate}%</td><td className="num font-semibold">{amt(Math.round((m.rate ?? 0) * (1 + m.gst_rate / 100) * 100) / 100)}</td><td className="num">{qtyFmt(m.min_stock)}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/inventory/materials?edit=${m.id}`} className="link mr-3 text-xs">Edit</Link>
                      <DeleteButton action={deleteMaterial} id={m.id} message={`Delete ${m.name}?`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
