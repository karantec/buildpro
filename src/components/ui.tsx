import Link from 'next/link';
import { cn } from '@/lib/utils';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className, pad = true }: {
  title?: string; actions?: React.ReactNode; children: React.ReactNode; className?: string; pad?: boolean;
}) {
  return (
    <section className={cn('card', className)}>
      {(title || actions) && (
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          {title && <h2 className="text-sm font-bold text-slate-800">{title}</h2>}
          {actions}
        </div>
      )}
      <div className={cn(pad && 'p-5')}>{children}</div>
    </section>
  );
}

const TONES = {
  slate: 'bg-slate-100 text-slate-700',
  green: 'bg-emerald-100 text-emerald-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  blue: 'bg-sky-100 text-sky-800',
} as const;
export type Tone = keyof typeof TONES;

export function Badge({ tone = 'slate', children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={cn('badge', TONES[tone])}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  Paid: 'green', Active: 'green', Completed: 'blue', Partial: 'amber', Unpaid: 'slate', Overdue: 'red',
  Planning: 'slate', 'On Hold': 'amber',
};
export const StatusBadge = ({ status }: { status: string }) => <Badge tone={STATUS_TONE[status] ?? 'slate'}>{status}</Badge>;

export function StatCard({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{label}</div>
      <div className={cn('mt-1.5 text-2xl font-bold tabular-nums text-slate-900', tone === 'good' && 'text-emerald-700', tone === 'bad' && 'text-red-600', tone === 'warn' && 'text-amber-700')}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="px-5 py-10 text-center text-sm text-slate-500">{children}</div>;
}

export function Field({ label, name, type = 'text', defaultValue, required, placeholder, step, min, max, hint, className, readOnly, maxLength }: {
  label: string; name: string; type?: string; defaultValue?: string | number | null; required?: boolean; placeholder?: string;
  step?: string; min?: string | number; max?: string | number; hint?: string; className?: string; readOnly?: boolean; maxLength?: number;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && <span className="text-red-500"> *</span>}</label>
      <input
        id={name} name={name} type={type} defaultValue={defaultValue ?? undefined} required={required} placeholder={placeholder}
        step={type === 'number' ? step ?? 'any' : undefined} min={min} max={max} readOnly={readOnly} maxLength={maxLength}
        className="input" autoComplete="off"
      />
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export type Opt = { value: string | number; label: string };
export function SelectField({ label, name, options, defaultValue, required, placeholder, className, hint }: {
  label: string; name: string; options: Opt[]; defaultValue?: string | number | null; required?: boolean; placeholder?: string; className?: string; hint?: string;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && <span className="text-red-500"> *</span>}</label>
      <select id={name} name={name} required={required} defaultValue={defaultValue ?? ''} className="input">
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export function TextAreaField({ label, name, defaultValue, rows = 3, className, placeholder, hint }: {
  label: string; name: string; defaultValue?: string | null; rows?: number; className?: string; placeholder?: string; hint?: string;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}</label>
      <textarea id={name} name={name} rows={rows} defaultValue={defaultValue ?? ''} placeholder={placeholder} className="input" />
      {hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

/** GET-form filter bar. Children are inputs; submit applies them as query params. */
export function FilterBar({ children, reset }: { children: React.ReactNode; reset?: string }) {
  return (
    <form method="get" className="mb-4 flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      {children}
      <button className="btn-dark" type="submit">Apply</button>
      {reset && <Link href={reset} className="btn-ghost">Reset</Link>}
    </form>
  );
}

export function ProgressBar({ pct, over }: { pct: number; over?: boolean }) {
  const w = Math.max(0, Math.min(100, pct));
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
      <div className={cn('h-full rounded-full', over ? 'bg-red-500' : pct > 85 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${w}%` }} />
    </div>
  );
}

export function Pill({ href, active, children }: { href: string; active?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn('rounded-full px-3.5 py-1.5 text-sm font-medium transition', active ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>
      {children}
    </Link>
  );
}

export const money = (n: number) => (n < 0 ? 'text-red-600' : '');
