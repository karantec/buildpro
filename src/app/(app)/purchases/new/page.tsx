import Link from 'next/link';
import BillBuilder from '@/components/BillBuilder';
import { PageHeader } from '@/components/ui';
import { getCompany, materialList, projectOptions, vendorOptions } from '@/lib/queries';
import { today } from '@/lib/utils';

export const metadata = { title: 'New vendor bill' };

export default async function NewBill() {
  const vendors = await vendorOptions();
  return (
    <>
      <PageHeader title="New vendor bill" subtitle="Record a purchase or subcontract bill with GST, TDS and site allocation." actions={<Link href="/purchases" className="btn-ghost">Cancel</Link>} />
      {vendors.length === 0 ? (
        <div className="alert-warn">Add a vendor first under <Link href="/vendors" className="link">Vendors</Link>.</div>
      ) : (
        <BillBuilder vendors={vendors} materials={await materialList()} projects={await projectOptions()} companyState={(await getCompany()).state_code} today={today()} />
      )}
    </>
  );
}
