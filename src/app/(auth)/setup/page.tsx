import { redirect } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import { ActionForm } from '@/components/forms';
import { Field, SelectField } from '@/components/ui';
import { setup } from '@/lib/actions/auth';
import { count } from '@/lib/db';
import { stateOptions } from '@/lib/utils';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up BuildPro' };

export default async function SetupPage() {
  if (await count('users')) redirect('/login');
  return (
    <AuthShell title="Set up your company" subtitle="One-time setup. You can change everything later in Settings.">
      <ActionForm action={setup} submitLabel="Create account & start" submitClass="btn-primary w-full" className="space-y-4">
        <Field label="Company name" name="company" required placeholder="e.g. Sharma Constructions Pvt Ltd" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="GSTIN" name="gstin" placeholder="20ABCDE1234F1Z5" maxLength={15} />
          <Field label="PAN" name="pan" placeholder="ABCDE1234F" maxLength={10} />
        </div>
        <SelectField label="State (for GST)" name="state_code" options={stateOptions} defaultValue="20" required />
        <hr className="border-slate-100" />
        <Field label="Your name" name="name" required />
        <Field label="Email" name="email" type="email" required />
        <Field label="Password" name="password" type="password" required hint="At least 8 characters." />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" name="seed_materials" defaultChecked className="h-4 w-4 rounded border-slate-300 text-amber-500" />
          Add starter materials (cement, steel, sand, bricks, aggregate)
        </label>
      </ActionForm>
    </AuthShell>
  );
}
