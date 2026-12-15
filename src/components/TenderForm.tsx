import Link from 'next/link';
import { ActionForm } from '@/components/forms';
import { Field, SelectField, TextAreaField } from '@/components/ui';
import { saveTender } from '@/lib/actions/tenders';
import { PAYMENT_MODES } from '@/lib/utils';

export default function TenderForm({ t }: { t?: any }) {
  return (
    <ActionForm action={saveTender} submitLabel={t ? 'Save tender' : 'Create tender'} footer={<Link href={t ? `/tenders/${t.id}` : '/tenders'} className="btn-ghost">Cancel</Link>}>
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Tender no." name="tender_no" required defaultValue={t?.tender_no} />
        <Field label="Tender / work name" name="name" required defaultValue={t?.name} className="lg:col-span-3" />
        <Field label="Department / client" name="department" defaultValue={t?.department} className="lg:col-span-2" />
        <Field label="Location" name="location" defaultValue={t?.location} />
        <Field label="Estimated cost (₹)" name="estimated_cost" type="number" min={0} defaultValue={t?.estimated_cost ?? 0} />
        <Field label="Submission date" name="submission_date" type="date" defaultValue={t?.submission_date} />
        <Field label="Opening date" name="opening_date" type="date" defaultValue={t?.opening_date} />
      </div>
      <h3 className="mb-3 mt-6 text-sm font-semibold text-slate-700">Security money / EMD</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Security money (₹)" name="emd_amount" type="number" min={0} defaultValue={t?.emd_amount ?? 0} />
        <SelectField label="Mode" name="emd_mode" placeholder="—" defaultValue={t?.emd_mode ?? ''} options={PAYMENT_MODES.map((m) => ({ value: m, label: m }))} />
        <Field label="Reference (DD / UTR / BG no.)" name="emd_ref" defaultValue={t?.emd_ref} />
        <Field label="Paid on" name="emd_date" type="date" defaultValue={t?.emd_date} />
        <SelectField label="Status" name="emd_status" defaultValue={t?.emd_status && t.emd_status !== 'None' ? t.emd_status : 'Paid'} options={['Paid', 'Refunded', 'Adjusted', 'Forfeited'].map((s) => ({ value: s, label: s }))} />
        <Field label="Refund date" name="emd_refund_date" type="date" defaultValue={t?.emd_refund_date} />
      </div>
      <div className="mt-4"><TextAreaField label="Notes" name="notes" rows={2} defaultValue={t?.notes} /></div>
    </ActionForm>
  );
}
