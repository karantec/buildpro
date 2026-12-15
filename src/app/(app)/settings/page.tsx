import Link from 'next/link';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Badge, Card, Field, PageHeader, SelectField, TextAreaField } from '@/components/ui';
import { changePassword, deleteUser, saveCompany, saveUser } from '@/lib/actions/masters';
import { requireUser } from '@/lib/auth';
import { find } from '@/lib/db';
import { getCompany } from '@/lib/queries';
import { stateOptions } from '@/lib/utils';

export const metadata = { title: 'Settings' };
const ROLES = [
  { value: 'admin', label: 'Admin — everything incl. settings & users' },
  { value: 'manager', label: 'Manager — enter and edit all data' },
  { value: 'viewer', label: 'Viewer — read-only' },
];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const me = await requireUser();
  const { edit } = await searchParams;
  const c = await getCompany();
  const isAdmin = me.role === 'admin';
  const users = isAdmin ? (await find<any>('users')).sort((a, b) => a.id - b.id) : [];
  const editing = edit ? users.find((u) => u.id === Number(edit)) : undefined;

  return (
    <>
      <PageHeader title="Settings" subtitle="Company profile used on invoices, and user access." />
      {!isAdmin && <div className="alert-warn mb-6">Only administrators can change company settings and users. You can change your own password below.</div>}

      <Card title="Company & GST profile" className="mb-6">
        <ActionForm action={saveCompany} submitLabel="Save company" hideSubmit={!isAdmin}>
          <fieldset disabled={!isAdmin} className="contents">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="Company name" name="name" required defaultValue={c.name} className="lg:col-span-2" />
              <Field label="GSTIN" name="gstin" defaultValue={c.gstin} maxLength={15} />
              <Field label="PAN" name="pan" defaultValue={c.pan} maxLength={10} />
              <SelectField label="State of registration" name="state_code" options={stateOptions} defaultValue={c.state_code} required hint="Intra-state sales/purchases get CGST+SGST, others IGST." />
              <Field label="Phone" name="phone" defaultValue={c.phone} />
              <Field label="Email" name="email" type="email" defaultValue={c.email} />
              <Field label="Invoice prefix" name="invoice_prefix" defaultValue={c.invoice_prefix} maxLength={10} hint="Invoices are numbered PREFIX/2026-27/001." />
              <TextAreaField label="Registered address" name="address" rows={2} defaultValue={c.address} className="sm:col-span-2" />
              <Field label="Bank name" name="bank_name" defaultValue={c.bank_name} />
              <Field label="Account number" name="bank_account" defaultValue={c.bank_account} />
              <Field label="IFSC" name="bank_ifsc" defaultValue={c.bank_ifsc} maxLength={11} />
              <TextAreaField label="Terms & conditions (printed on invoices)" name="terms" rows={3} defaultValue={c.terms} className="sm:col-span-2 lg:col-span-4" />
            </div>
          </fieldset>
        </ActionForm>
      </Card>

      {isAdmin && (
        <Card title="Users" className="mb-6" pad={false}>
          <div className="border-b border-slate-100 p-5">
            <ActionForm key={editing?.id ?? 'new'} action={saveUser} resetOnSuccess={!editing} submitLabel={editing ? 'Save user' : 'Add user'}
              footer={editing ? <Link href="/settings" className="btn-ghost">Cancel</Link> : undefined}>
              {editing && <input type="hidden" name="id" value={editing.id} />}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Name" name="name" required defaultValue={editing?.name} />
                <Field label="Email" name="email" type="email" required defaultValue={editing?.email} />
                <SelectField label="Role" name="role" options={ROLES} defaultValue={editing?.role ?? 'manager'} />
                <Field label={editing ? 'New password (optional)' : 'Password'} name="password" type="password" required={!editing} hint="At least 8 characters." />
              </div>
              {editing && (
                <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" name="active" defaultChecked={!!editing.active} className="h-4 w-4 rounded border-slate-300" /> Account is active
                </label>
              )}
              {!editing && <input type="hidden" name="active" value="on" />}
            </ActionForm>
          </div>
          <table className="tbl">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">{u.name}{u.id === me.id && <span className="ml-2 text-xs text-slate-400">(you)</span>}</td>
                  <td>{u.email}</td>
                  <td className="capitalize">{u.role}</td>
                  <td>{u.active ? <Badge tone="green">Active</Badge> : <Badge>Disabled</Badge>}</td>
                  <td className="whitespace-nowrap text-right">
                    <Link href={`/settings?edit=${u.id}`} className="link mr-3 text-xs">Edit</Link>
                    {u.id !== me.id && <DeleteButton action={deleteUser} id={u.id} message={`Remove ${u.name}?`} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card title="Change my password">
        <ActionForm action={changePassword} submitLabel="Change password" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2 lg:max-w-xl">
            <Field label="Current password" name="current" type="password" required />
            <Field label="New password" name="next" type="password" required />
          </div>
        </ActionForm>
      </Card>
    </>
  );
}
