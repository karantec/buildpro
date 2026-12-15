import Link from 'next/link';
import ProjectForm from '@/components/ProjectForm';
import { Card, PageHeader } from '@/components/ui';

export const metadata = { title: 'New project' };

export default function NewProject() {
  return (
    <>
      <PageHeader title="New project" subtitle="Create a site account. You can add the BOQ right after." actions={<Link href="/projects" className="btn-ghost">Cancel</Link>} />
      <Card><ProjectForm /></Card>
    </>
  );
}
