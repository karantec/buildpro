import Link from 'next/link';
import { notFound } from 'next/navigation';
import QuotationBuilder from '@/components/QuotationBuilder';
import { PageHeader } from '@/components/ui';
import { byId, find } from '@/lib/db';
import { getCompany, materialList, projectOptions, vendorOptions } from '@/lib/queries';
import { today } from '@/lib/utils';

export const metadata = { title: 'New quotation' };

export default async function NewQuotation({ searchParams }: { searchParams: Promise<{ edit?: string; work?: string }> }) {
  const sp = await searchParams;
  const [vendors, projects, mats, company, all] = await Promise.all([vendorOptions(), projectOptions(), materialList(), getCompany(), find<any>('quotations')]);
  const init = sp.edit ? await byId<any>('quotations', Number(sp.edit)) : null;
  if (sp.edit && !init) notFound();
  const works = [...new Set(all.map((q) => q.work_name as string))].sort();
  return (
    <>
      <PageHeader title={init ? `Edit ${init.quote_name}` : 'New quotation'} subtitle="One agency's offer for one work."
        actions={<Link href={init ? `/quotations/${init.id}` : '/quotations'} className="btn-ghost">Cancel</Link>} />
      <QuotationBuilder vendors={vendors} projects={projects} materials={mats.map((m) => ({ name: m.name, unit: m.unit, hsn: m.hsn ?? null, gst_rate: m.gst_rate }))}
        works={works} today={today()} companyState={company.state_code} init={init ?? (sp.work ? { work_name: sp.work } : undefined)} />
    </>
  );
}
