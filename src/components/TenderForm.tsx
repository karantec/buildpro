import Link from "next/link";
import { ActionForm } from "@/components/forms";
import TenderExtra from "@/components/TenderExtra";
import { Field, TextAreaField } from "@/components/ui";
import { saveTender } from "@/lib/actions/tenders";

export default function TenderForm({ t }: { t?: any }) {
  return (
    <ActionForm
      action={saveTender}
      submitLabel={t ? "Save tender" : "Create tender"}
      footer={
        <Link href={t ? `/tenders/${t.id}` : "/tenders"} className="btn-ghost">
          Cancel
        </Link>
      }
    >
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field
          label="Tender no."
          name="tender_no"
          required
          defaultValue={t?.tender_no}
        />
        <Field
          label="Tender / work name"
          name="name"
          required
          defaultValue={t?.name}
          className="lg:col-span-3"
        />
        <Field
          label="Tender agency name"
          name="agency_name"
          defaultValue={t?.agency_name}
          className="lg:col-span-2"
        />
        <TextAreaField
          label="Tender agency address"
          name="agency_address"
          rows={2}
          defaultValue={t?.agency_address}
          className="lg:col-span-2"
        />
        <Field
          label="Department / client"
          name="department"
          defaultValue={t?.department}
          className="lg:col-span-2"
        />
        <Field label="Location" name="location" defaultValue={t?.location} />
        <Field
          label="Submission date"
          name="submission_date"
          type="date"
          defaultValue={t?.submission_date}
        />
        <Field
          label="Opening date"
          name="opening_date"
          type="date"
          defaultValue={t?.opening_date}
        />
      </div>
      <TenderExtra t={t} />
      <div className="mt-4">
        <TextAreaField
          label="Notes"
          name="notes"
          rows={2}
          defaultValue={t?.notes}
        />
      </div>
    </ActionForm>
  );
}
