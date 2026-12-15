import { Pill } from '@/components/ui';

export default function LabourTabs({ active }: { active: 'attendance' | 'workers' | 'wages' }) {
  return (
    <div className="mb-5 flex flex-wrap gap-2">
      <Pill href="/labour" active={active === 'attendance'}>Daily attendance</Pill>
      <Pill href="/labour/wages" active={active === 'wages'}>Advances & wage payments</Pill>
      <Pill href="/labour/workers" active={active === 'workers'}>Workers</Pill>
    </div>
  );
}
