import TenderForm from "@/components/TenderForm";
import { Card, PageHeader } from "@/components/ui";

export const metadata = { title: "New tender" };
export default function NewTender() {
  return (
    <>
      <PageHeader
        title="New tender"
        subtitle="Enter the tender details and the security money, then add bidders to see the L1 ranking."
      />
      <Card>
        <TenderForm />
      </Card>
    </>
  );
}
