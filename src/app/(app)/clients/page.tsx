import Link from 'next/link';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Card, Empty, Field, PageHeader, SelectField, TextAreaField } from '@/components/ui';
import { deleteClient, saveClient } from '@/lib/actions/masters';
import { find } from '@/lib/db';
import { amt, stateLabel, stateOptions } from '@/lib/utils';

export const metadata = { title: 'Clients' };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const { edit } = await searchParams;
  const [clients, projects, invoices, receipts] = await Promise.all([find<any>('clients'), find<any>('projects'), find<any>('invoices'), find<any>('client_receipts', { kind: 'RECEIPT' })]);
  const rows = clients.sort((x, y) => x.name.localeCompare(y.name)).map((c) => ({
    ...c, projects: projects.filter((p) => p.client_id === c.id).length,
    outstanding: invoices.filter((i) => i.client_id === c.id).reduce((s, i) => s + i.net_payable, 0) - receipts.filter((r) => r.client_id === c.id).reduce((s, r) => s + r.amount, 0),
  }));
  const editing = edit ? rows.find((r) => r.id === Number(edit)) : undefined;
  return (
    <>
      <PageHeader title="Clients" subtitle="Customers you bill. GSTIN and state drive tax invoices." />
      <Card title={editing ? `Edit ${editing.name}` : 'Add client'} className="mb-6">
        <ActionForm key={editing?.id ?? 'new'} action={saveClient} resetOnSuccess={!editing} submitLabel={editing ? 'Save changes' : 'Add client'}
          footer={editing ? <Link href="/clients" className="btn-ghost">Cancel</Link> : undefined}>
          {editing && <input type="hidden" name="id" value={editing.id} />}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Client name" name="name" required defaultValue={editing?.name} className="lg:col-span-2" />
            <Field label="GSTIN" name="gstin" defaultValue={editing?.gstin} maxLength={15} placeholder="20ABCDE1234F1Z5" />
            <Field label="PAN" name="pan" defaultValue={editing?.pan} maxLength={10} />
            <SelectField label="State" name="state_code" options={stateOptions} defaultValue={editing?.state_code ?? ''} placeholder="Auto from GSTIN" />
            <Field label="Contact person" name="contact_person" defaultValue={editing?.contact_person} />
            <Field label="Phone" name="phone" defaultValue={editing?.phone} />
            <Field label="Email" name="email" type="email" defaultValue={editing?.email} />
            <TextAreaField label="Address" name="address" rows={2} defaultValue={editing?.address} className="sm:col-span-2 lg:col-span-4" />
          </div>
        </ActionForm>
      </Card>
      <Card pad={false}>
        {rows.length === 0 ? <Empty>No clients yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Client</th><th>GSTIN</th><th>State</th><th>Contact</th><th className="num">Projects</th><th className="num">Outstanding</th><th /></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td className="font-medium">{c.name}</td>
                    <td className="font-mono text-xs">{c.gstin ?? '—'}</td>
                    <td>{stateLabel(c.state_code)}</td>
                    <td>{c.contact_person ?? '—'}<div className="text-xs text-slate-400">{c.phone}</div></td>
                    <td className="num">{c.projects}</td>
                    <td className={`num ${c.outstanding > 0.5 ? 'font-semibold text-amber-700' : ''}`}>{amt(c.outstanding)}</td>
                    <td className="whitespace-nowrap text-right">
                      <Link href={`/clients?edit=${c.id}`} className="link mr-3 text-xs">Edit</Link>
                      <DeleteButton action={deleteClient} id={c.id} message={`Delete ${c.name}?`} />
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
