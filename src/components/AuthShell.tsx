import { BarChart3, Boxes, HardHat, Receipt } from 'lucide-react';

const POINTS = [
  { icon: Boxes, text: 'BOQ, estimates and material stock for every site' },
  { icon: HardHat, text: 'Daily attendance, advances and wage settlement' },
  { icon: Receipt, text: 'RA bills, GST invoices and outstanding tracking' },
  { icon: BarChart3, text: 'Budget vs actual and profit, site by site' },
];

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07]"
          style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fbbf24 0 2px, transparent 2px 22px)' }}
        />
        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
            <HardHat className="h-6 w-6" />
          </div>
          <span className="text-2xl font-bold tracking-tight">BuildPro</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-4xl font-bold leading-tight tracking-tight">Every site. Every rupee. One ledger.</h2>
          <ul className="mt-8 space-y-4">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-slate-300">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-slate-800 text-amber-400"><Icon className="h-4 w-4" /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-500">Built for Indian contractors — GST, TDS, retention and RA bills included.</p>
      </div>
      <div className="flex items-center justify-center bg-slate-50 p-6">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-slate-950"><HardHat className="h-5 w-5" /></div>
            <span className="text-xl font-bold">BuildPro</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">{subtitle}</p>
          <div className="card p-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
