import Link from 'next/link';
import { BarChart3, Clock, Landmark, Percent, Wallet } from 'lucide-react';
import { Card, PageHeader } from '@/components/ui';
import { projectOptions } from '@/lib/queries';

export const metadata = { title: 'Reports' };

const REPORTS = [
  { href: '/reports/site-pnl', icon: BarChart3, title: 'Site-wise profit & loss', text: 'Income, material, labour, subcontract and other cost, budget vs actual and profit for every project.' },
  { href: '/reports/gst', icon: Percent, title: 'GST summary & registers', text: 'Output tax on invoices, input tax credit on vendor bills, net liability by month, sales and purchase registers.' },
  { href: '/reports/receivables', icon: Landmark, title: 'Client receivables ageing', text: 'Outstanding RA bills by client and age bucket.' },
  { href: '/reports/payables', icon: Wallet, title: 'Vendor payables ageing', text: 'What you owe vendors and subcontractors, by due-date bucket.' },
];

export default async function ReportsIndex() {
  const projects = await projectOptions();
  return (
    <>
      <PageHeader title="Reports & GST" subtitle="Financial reports for the year, exportable to CSV or printable as PDF." />
      <div className="grid gap-4 md:grid-cols-2">
        {REPORTS.map(({ href, icon: Icon, title, text }) => (
          <Link key={href} href={href} className="card flex gap-4 p-5 transition hover:border-amber-300 hover:shadow-md">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-700"><Icon className="h-5 w-5" /></span>
            <span><span className="block font-bold text-slate-900">{title}</span><span className="mt-1 block text-sm text-slate-500">{text}</span></span>
          </Link>
        ))}
        <div className="card flex gap-4 p-5 opacity-90"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600"><Clock className="h-5 w-5" /></span>
          <span><span className="block font-bold">Other exports</span><span className="mt-1 block text-sm text-slate-500">Download invoices, vendor bills, expenses and BOQ as CSV from their own pages.</span></span></div>
      </div>
      <Card title="Total bill PDF (project-wise)" className="mt-6">
        {projects.length === 0 ? <p className="text-sm text-slate-500">No projects yet.</p> : (
          <div className="flex flex-wrap gap-2">
            {projects.map((p) => <a key={p.id} href={`/api/pdf/project-bills/${p.id}`} className="btn-ghost">{p.code} · {p.name}</a>)}
          </div>
        )}
      </Card>
    </>
  );
}
