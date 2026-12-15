import { ActionForm } from '@/components/forms';
import { Field, SelectField, TextAreaField } from '@/components/ui';
import { saveProject } from '@/lib/actions/masters';
import { clientOptions } from '@/lib/queries';
import { stateOptions } from '@/lib/utils';

const STATUS = ['Planning', 'Active', 'On Hold', 'Completed'].map((s) => ({ value: s, label: s }));

export default async function ProjectForm({ project }: { project?: any }) {
  const clients = await clientOptions();
  return (
    <ActionForm action={saveProject} submitLabel={project ? 'Save changes' : 'Create project'}>
      {project && <input type="hidden" name="id" value={project.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Project / site name" name="name" required defaultValue={project?.name} className="lg:col-span-2" placeholder="e.g. Sakchi Residential Block A" />
        <Field label="Project code" name="code" defaultValue={project?.code} placeholder="Auto if blank" />
        <div>
          <label className="label" htmlFor="client_name">Client name</label>
          <input id="client_name" name="client_name" list="client-list" autoComplete="off" className="input" placeholder="Type client name…"
            defaultValue={clients.find((c) => c.id === project?.client_id)?.name ?? ''} />
          <datalist id="client-list">{clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
          <p className="mt-1 text-xs text-slate-400">Pick an existing client or type a new name — it is added to Clients automatically.</p>
        </div>
        <Field label="Site location" name="location" defaultValue={project?.location} />
        <SelectField label="Place of supply (state)" name="state_code" options={stateOptions} defaultValue={project?.state_code ?? ''} placeholder="Same as company state"
          hint="State where the work is done — decides CGST/SGST vs IGST." />
        <Field label="Start date" name="start_date" type="date" defaultValue={project?.start_date} />
        <Field label="End date (planned)" name="end_date" type="date" defaultValue={project?.end_date} />
        <SelectField label="Status" name="status" options={STATUS} defaultValue={project?.status ?? 'Active'} required />
        <Field label="Contract value (₹, ex-GST)" name="contract_value" type="number" min={0} defaultValue={project?.contract_value ?? 0} />
        <Field label="Other budget (₹)" name="other_budget" type="number" min={0} defaultValue={project?.other_budget ?? 0} hint="Subcontract, equipment and overheads not in the BOQ." />
      </div>
      <h3 className="mb-3 mt-6 text-sm font-bold text-slate-700">Billing defaults</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="GST rate %" name="gst_rate" type="number" min={0} max={28} defaultValue={project?.gst_rate ?? 18} />
        <Field label="Retention %" name="retention_pct" type="number" min={0} max={100} defaultValue={project?.retention_pct ?? 5} />
        <Field label="TDS % (by client)" name="tds_pct" type="number" min={0} max={100} defaultValue={project?.tds_pct ?? 2} />
        <Field label="Advance recovery %" name="advance_recovery_pct" type="number" min={0} max={100} defaultValue={project?.advance_recovery_pct ?? 10} hint="Share of each bill set against the advance." />
      </div>
      <TextAreaField label="Notes" name="notes" defaultValue={project?.notes} className="mt-4" />
    </ActionForm>
  );
}
