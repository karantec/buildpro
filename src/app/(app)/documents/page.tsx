import { Download } from 'lucide-react';
import { ActionForm, DeleteButton } from '@/components/forms';
import { Badge, Card, Empty, Field, FilterBar, PageHeader, SelectField } from '@/components/ui';
import { deleteDocument, uploadDocument } from '@/lib/actions/documents';
import { find } from '@/lib/db';
import { DOC_KINDS } from '@/lib/files';
import { projectOptions } from '@/lib/queries';
import { fmtDate } from '@/lib/utils';

export const metadata = { title: 'Challans & GST bills' };
const REF_LABEL: Record<string, string> = { receipt: 'Client receipt', stock_move: 'Stock purchase', bill: 'Vendor bill' };

export default async function DocumentsPage({ searchParams }: { searchParams: Promise<{ project?: string; kind?: string }> }) {
  const sp = await searchParams;
  const projectId = Number(sp.project) || null;
  const projects = await projectOptions();
  const pmap = new Map(projects.map((p) => [p.id, p]));
  const filt: any = {};
  if (projectId) filt.project_id = projectId;
  if (sp.kind && DOC_KINDS[sp.kind]) filt.kind = sp.kind;
  const docs = (await find<any>('documents', filt)).sort((a, b) => b.id - a.id).slice(0, 300);
  const kb = (n: number) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

  // Group by project so each site's papers sit together.
  const groups = new Map<number | null, any[]>();
  for (const d of docs) groups.set(d.project_id ?? null, [...(groups.get(d.project_id ?? null) ?? []), d]);

  return (
    <>
      <PageHeader title="Challans & GST bills" subtitle="Project-wise uploaded challans, GST bills and other papers (PDF / JPG / PNG, up to 8 MB)." />
      <Card title="Upload a file" className="mb-6">
        <ActionForm action={uploadDocument} submitLabel="Upload" resetOnSuccess>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <SelectField label="Project" name="project_id" required placeholder="— Select —" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: `${p.code} · ${p.name}` }))} />
            <SelectField label="Type" name="kind" options={Object.entries(DOC_KINDS).map(([v, l]) => ({ value: v, label: l }))} />
            <Field label="Title / bill no." name="title" />
            <label className="block lg:col-span-2"><span className="label">File</span><input type="file" name="file" required accept="application/pdf,image/*" className="input" /></label>
          </div>
        </ActionForm>
      </Card>
      <FilterBar reset="/documents">
        <SelectField label="Project" name="project" placeholder="All projects" defaultValue={projectId ?? ''} options={projects.map((p) => ({ value: p.id, label: p.code }))} />
        <SelectField label="Type" name="kind" placeholder="All types" defaultValue={sp.kind ?? ''} options={Object.entries(DOC_KINDS).map(([v, l]) => ({ value: v, label: l }))} />
      </FilterBar>
      {docs.length === 0 ? <Card><Empty>No files yet.</Empty></Card> : [...groups].map(([pid, list]) => (
        <Card key={pid ?? 'none'} title={pid ? `${pmap.get(pid)?.code ?? ''} · ${pmap.get(pid)?.name ?? ''}` : 'No project'} className="mb-6" pad={false}>
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Type</th><th>Title / file</th><th>Linked to</th><th>Uploaded</th><th className="num">Size</th><th /></tr></thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id}>
                    <td><Badge tone={d.kind === 'GST_BILL' ? 'blue' : d.kind === 'CHALLAN' ? 'amber' : 'slate'}>{DOC_KINDS[d.kind] ?? d.kind}</Badge></td>
                    <td className="font-medium">{d.title || d.original_name}<div className="text-xs text-slate-400">{d.original_name}</div></td>
                    <td>{d.ref_type ? REF_LABEL[d.ref_type] ?? d.ref_type : '—'}</td>
                    <td className="whitespace-nowrap">{fmtDate(String(d.created_at).slice(0, 10))}<div className="text-xs text-slate-400">{d.uploaded_by}</div></td>
                    <td className="num">{kb(d.size)}</td>
                    <td className="whitespace-nowrap text-right">
                      <a href={`/api/files/${d.id}`} target="_blank" className="link mr-3 text-xs"><Download className="mr-1 inline h-3 w-3" />Open</a>
                      <DeleteButton action={deleteDocument} id={d.id} message="Delete this file?" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </>
  );
}
