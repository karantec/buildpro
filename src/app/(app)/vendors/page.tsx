import Link from 'next/link';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, PageHeader, SelectField, TextAreaField } from '@/components/ui';
import { deleteVendor, saveVendor } from '@/lib/actions/masters';
import { find } from '@/lib/db';
import { vendorBalances } from '@/lib/queries';
import { amt, stateLabel, stateOptions } from '@/lib/utils';

export const metadata = { title: 'Vendors' };
const CATEGORIES = ['Material Supplier', 'Subcontractor', 'Equipment Hire', 'Transport', 'Other'];

export default async function VendorsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const rows = (await find<any>('vendors')).sort((a, b) => a.name.localeCompare(b.name));
  const bal = new Map((await vendorBalances()).map((v) => [v.id, v]));
  const editing = edit ? rows.find((r) => r.id === Number(edit)) : undefined;
  return (
    <>
      <PageHeader title="Vendors & Subcontractors" subtitle="Suppliers, subcontractors and equipment owners you buy from or pay." />
      <Card title={editing ? `Edit ${editing.name}` : 'Add vendor'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveVendor} resetOnSuccess={!editing} submitLabel={editing ? 'Save changes' : 'Add vendor'}
          footer={editing ? <Link href="/vendors" className="btn-ghost">Cancel</Link> : undefined}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Vendor name" name="name" required defaultValue={editing?.name} className="lg:col-span-2" />
            <SelectField label="Category" name="category" options={CATEGORIES.map((c) => ({ value: c, label: c }))} defaultValue={editing?.category ?? 'Material Supplier'} />
            <Field label="Default TDS %" name="tds_pct" type="number" min={0} max={30} defaultValue={editing?.tds_pct ?? 0} hint="e.g. 1% / 2% for subcontractors (194C)." />
            <Field label="GSTIN" name="gstin" defaultValue={editing?.gstin} maxLength={15} />
            <Field label="PAN" name="pan" defaultValue={editing?.pan} maxLength={10} />
            <SelectField label="State" name="state_code" options={stateOptions} defaultValue={editing?.state_code ?? ''} placeholder="Auto from GSTIN" />
            <Field label="Phone" name="phone" defaultValue={editing?.phone} />
            <Field label="Email" name="email" type="email" defaultValue={editing?.email} className="lg:col-span-2" />
            <TextAreaField label="Address" name="address" rows={2} defaultValue={editing?.address} className="lg:col-span-2" />
          </div>
        </ActionForm>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No vendors yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Vendor</th><th>Category</th><th>GSTIN</th><th>State</th><th className="num">Billed</th><th className="num">Paid</th><th className="num">Payable</th><th /></tr></thead>
              <tbody>
                {rows.map((v) => {
                  const b = bal.get(v.id);
                  return (
                    <tr key={v.id}>
                      <td className="font-medium">{v.name}<div className="text-xs text-slate-400">{v.phone}</div></td>
                      <td>{v.category}</td>
                      <td className="font-mono text-xs">{v.gstin ?? '—'}</td>
                      <td>{stateLabel(v.state_code)}</td>
                      <td className="num">{amt(b?.billed)}</td>
                      <td className="num">{amt(b?.paid)}</td>
                      <td className={`num ${(b?.outstanding ?? 0) > 0.5 ? 'font-semibold text-amber-700' : ''}`}>{amt(b?.outstanding)}</td>
                      <td className="whitespace-nowrap text-right">
                        <Link href={`/purchases?vendor=${v.id}`} className="link mr-3 text-xs">Bills</Link>
                        <Link href={`/vendors?edit=${v.id}`} className="link mr-3 text-xs">Edit</Link>
                        <DeleteButton action={deleteVendor} id={v.id} message={`Delete ${v.name}?`} />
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
