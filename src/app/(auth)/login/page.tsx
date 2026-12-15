import { redirect } from 'next/navigation';
import AuthShell from '@/components/AuthShell';
import { ActionForm } from '@/components/forms';
import { Field } from '@/components/ui';
import { login } from '@/lib/actions/auth';
import { getSession } from '@/lib/auth';
import { count } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (!(await count('users'))) redirect('/setup');
  if (await getSession()) redirect('/');
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to manage your sites, bills and accounts.">
      <ActionForm action={login} submitLabel="Sign in" submitClass="btn-primary w-full" className="space-y-4">
        <Field label="Email" name="email" type="email" required />
        <Field label="Password" name="password" type="password" required />
      </ActionForm>
    </AuthShell>
  );
}
