import Link from 'next/link';
import { notFound } from 'next/navigation';
import ProjectForm from '@/components/ProjectForm';
import { DeleteButton } from '@/components/forms';
import { Card, PageHeader } from '@/components/ui';
import { deleteProject } from '@/lib/actions/masters';
import { byId } from '@/lib/db';

export const metadata = { title: 'Edit project' };

export default async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await byId<any>('projects', Number(id));
  if (!project) notFound();
  return (
    <>
      <PageHeader title={`Edit ${project.name}`} subtitle={project.code} actions={<Link href={`/projects/${project.id}`} className="btn-ghost">Back</Link>} />
      <Card><ProjectForm project={project} /></Card>
      <Card title="Danger zone" className="mt-6">
        <p className="mb-3 text-sm text-slate-500">A project can only be deleted if it has no bills, stock, labour or expense entries. Otherwise mark it Completed.</p>
        <DeleteButton action={deleteProject} id={project.id} label="Delete this project" message="Delete this project permanently?" />
      </Card>
    </>
  );
}
