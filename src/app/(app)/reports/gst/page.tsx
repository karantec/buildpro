import { Download } from 'lucide-react';
import { PrintButton } from '@/components/forms';
import { Card, Empty, FilterBar, PageHeader, SelectField, StatCard } from '@/components/ui';
import { gstMonthly, purchaseRegister, salesRegister } from '@/lib/queries';
import { amt, fmtDate, fyLabel, fyOptions, inr, monthLabel, resolvePeriod } from '@/lib/utils';

export const metadata = { title: 'GST report' };

export default async function GstReport({ searchParams }: { searchParams: Promise<{ fy?: string }> }) {
  const sp = await searchParams;
  const p = resolvePeriod(sp);
  const months = await gstMonthly(p.from, p.to);
  const sales = await salesRegister(p.from, p.to);
  const purchases = await purchaseRegister(p.from, p.to);
  const out = months.reduce((s, m) => s + m.out_tax, 0);
  const inp = months.reduce((s, m) => s + m.in_tax, 0);
  return (
    <>
      <PageHeader title="GST Summary" subtitle={`FY ${fyLabel(Number(p.fy))} · output tax on invoices vs input tax credit on eligible vendor bills and expenses`}
        actions={<><a href={`/api/export/sales-register?fy=${p.fy}`} className="btn-ghost"><Download className="h-4 w-4" /> Sales CSV</a><a href={`/api/export/purchase-register?fy=${p.fy}`} className="btn-ghost"><Download className="h-4 w-4" /> Purchase CSV</a><a href={`/api/pdf/report/gst?fy=${p.fy}`} className="btn-primary"><Download className="h-4 w-4" /> PDF</a><PrintButton /></>} />
      <FilterBar reset="/reports/gst"><SelectField label="Financial year" name="fy" options={fyOptions()} defaultValue={p.fy} /></FilterBar>
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
        <StatCard label="Output GST" value={inr(out)} /><StatCard label="Input tax credit" value={inr(inp)} />
        <StatCard label={out - inp >= 0 ? 'Net GST payable' : 'Net ITC carry-forward'} value={inr(Math.abs(out - inp))} tone={out - inp > 0 ? 'warn' : 'good'} />
      </div>
      <Card title="Monthly liability" className="mb-6" pad={false}>
        {months.length === 0 ? <Empty>No GST transactions in this year.</Empty> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Month</th><th className="num">Sales taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Output tax</th><th className="num">Purchase taxable</th><th className="num">ITC</th><th className="num">Net payable</th></tr></thead>
            <tbody>{months.map((m) => (
              <tr key={m.month}><td className="font-medium">{monthLabel(m.month)}</td><td className="num">{amt(m.out_taxable)}</td><td className="num">{amt(m.out_cgst)}</td><td className="num">{amt(m.out_sgst)}</td><td className="num">{amt(m.out_igst)}</td><td className="num font-medium">{amt(m.out_tax)}</td><td className="num">{amt(m.in_taxable)}</td><td className="num">{amt(m.in_tax)}</td><td className={`num font-semibold ${m.net < 0 ? 'text-emerald-700' : ''}`}>{amt(m.net)}</td></tr>
            ))}</tbody>
            <tfoot><tr><td>Total</td><td className="num">{amt(months.reduce((s, m) => s + m.out_taxable, 0))}</td><td className="num">{amt(months.reduce((s, m) => s + m.out_cgst, 0))}</td><td className="num">{amt(months.reduce((s, m) => s + m.out_sgst, 0))}</td><td className="num">{amt(months.reduce((s, m) => s + m.out_igst, 0))}</td><td className="num">{amt(out)}</td><td className="num">{amt(months.reduce((s, m) => s + m.in_taxable, 0))}</td><td className="num">{amt(inp)}</td><td className="num">{amt(out - inp)}</td></tr></tfoot>
          </table></div>
        )}
      </Card>
      <Card title={`Sales register (${sales.length})`} className="mb-6" pad={false}>
        {sales.length === 0 ? <Empty>No invoices.</Empty> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Invoice</th><th>Date</th><th>Client</th><th>GSTIN</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Total</th></tr></thead>
            <tbody>{sales.map((s) => (<tr key={s.inv_no}><td className="font-medium">{s.inv_no}</td><td className="whitespace-nowrap">{fmtDate(s.inv_date)}</td><td>{s.client}</td><td className="font-mono text-xs">{s.client_gstin ?? '—'}</td><td className="num">{amt(s.taxable)}</td><td className="num">{amt(s.cgst)}</td><td className="num">{amt(s.sgst)}</td><td className="num">{amt(s.igst)}</td><td className="num">{amt(s.invoice_total)}</td></tr>))}</tbody>
          </table></div>
        )}
      </Card>
      <Card title={`Purchase register (${purchases.length})`} pad={false}>
        {purchases.length === 0 ? <Empty>No vendor bills.</Empty> : (
          <div className="overflow-x-auto"><table className="tbl">
            <thead><tr><th>Bill</th><th>Date</th><th>Vendor</th><th>GSTIN</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th><th className="num">IGST</th><th className="num">Total</th><th>ITC</th></tr></thead>
            <tbody>{purchases.map((s) => (<tr key={s.vendor + s.bill_no}><td className="font-medium">{s.bill_no}</td><td className="whitespace-nowrap">{fmtDate(s.bill_date)}</td><td>{s.vendor}</td><td className="font-mono text-xs">{s.vendor_gstin ?? '—'}</td><td className="num">{amt(s.taxable)}</td><td className="num">{amt(s.cgst)}</td><td className="num">{amt(s.sgst)}</td><td className="num">{amt(s.igst)}</td><td className="num">{amt(s.total)}</td><td>{s.itc}</td></tr>))}</tbody>
          </table></div>
        )}
      </Card>
    </>
  );
}
