import Link from 'next/link';
import { Card, Empty, PageHeader, StatusBadge } from '@/components/ui';
import { siteFinancials } from '@/lib/queries';
import { find } from '@/lib/db';
import { amt } from '@/lib/utils';

export const metadata = { title: 'BOQ & Estimates' };

export default async function BoqIndex() {
  const sites = await siteFinancials();
  const counts = new Map<number, number>();
  for (const i of await find<any>('boq_items')) counts.set(i.project_id, (counts.get(i.project_id) ?? 0) + 1);
  return (
    <>
      <PageHeader title="BOQ & Estimates" subtitle="Bill of quantities with material and labour rates for each project." />
      <Card pad={false}>
        {sites.length === 0 ? <Empty>Create a project first, then add its BOQ.</Empty> : (
          <div className="overflow-x-auto">
            <table className="tbl">
              <thead><tr><th>Project</th><th>Status</th><th className="num">Items</th><th className="num">Material est.</th><th className="num">Labour est.</th><th className="num">Estimated cost</th><th className="num">Client value</th><th className="num">Est. margin</th><th /></tr></thead>
              <tbody>
                {sites.map((s) => {
                  const est = s.boq_material + s.boq_labour;
                  const margin = s.boq_client_value > 0 ? ((s.boq_client_value - est) / s.boq_client_value) * 100 : 0;
                  return (
                    <tr key={s.id}>
                      <td><div className="font-medium">{s.name}</div><div className="text-xs text-slate-400">{s.code}</div></td>
                      <td><StatusBadge status={s.status} /></td>
                      <td className="num">{counts.get(s.id) ?? 0}</td>
                      <td className="num">{amt(s.boq_material)}</td>
                      <td className="num">{amt(s.boq_labour)}</td>
                      <td className="num font-semibold">{amt(est)}</td>
                      <td className="num">{amt(s.boq_client_value)}</td>
                      <td className={`num ${margin < 0 ? 'text-red-600' : ''}`}>{s.boq_client_value > 0 ? margin.toFixed(1) + '%' : '—'}</td>
                      <td className="text-right"><Link href={`/projects/${s.id}/boq`} className="btn-ghost btn-sm">Open BOQ</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
