'use server';

import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { calcEquipment, nowLocal } from '../utils';
import { fail, isDateTime, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

/** Log a hire of JCB / excavator / crane etc. Leave "end" empty while the machine is still working. */
export async function saveEquipment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Select the site.');
  const equipment = str(fd, 'equipment');
  if (!equipment) return fail('Select or type the machine (e.g. JCB).');
  const start = str(fd, 'start_at');
  const end = str(fd, 'end_at');
  if (!isDateTime(start)) return fail('Enter the start date and time.');
  if (end && !isDateTime(end)) return fail('Enter a valid end date and time.');
  if (end && end <= start) return fail('End must be after the start.');
  const basis = str(fd, 'rate_basis') === 'DAY' ? 'DAY' : 'HOUR';
  const rate = num(fd, 'rate');
  if (!(rate > 0)) return fail('Enter the hire rate.');
  const idle = Math.max(0, num(fd, 'idle_hours'));
  const gstRate = Math.min(28, Math.max(0, num(fd, 'gst_rate')));
  const vendorId = optId(fd, 'vendor_id');
  const c = calcEquipment(start, end || null, basis, rate, idle, gstRate);
  const p = {
    project_id: projectId, equipment, reg_no: nul(str(fd, 'reg_no')), vendor_id: vendorId, operator: nul(str(fd, 'operator')), start_at: start, end_at: end || null,
    rate_basis: basis, rate, idle_hours: idle, qty: c.qty, amount: c.amount, gst_rate: gstRate, gst_amount: c.gst, total: c.total,
    itc_eligible: fd.get('itc_eligible') === 'on' && gstRate > 0 ? 1 : 0, notes: nul(str(fd, 'notes')),
  };
  if (id) await updateOne('equipment_logs', id, p);
  else await insert('equipment_logs', p);
  refresh('/expenses/equipment');
  return ok(id ? 'Hire entry updated' : end ? 'Hire entry saved' : 'Machine is now running — press Stop when it finishes');
}

/** Stops a running machine now and works out its bill. */
export async function stopEquipment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const e = await byId<any>('equipment_logs', id);
  if (!e || !id) return fail('Entry not found.');
  const now = nowLocal();
  if (now < e.start_at) return fail('The machine has not run yet — the start time is in the future.');
  // Stopping within the same minute it started still bills at least one minute.
  const end = now > e.start_at ? now : new Date(Date.parse(e.start_at + ':00Z') + 60000).toISOString().slice(0, 16);
  const c = calcEquipment(e.start_at, end, e.rate_basis, e.rate, e.idle_hours ?? 0, e.gst_rate ?? 0);
  await updateOne('equipment_logs', id, { end_at: end, qty: c.qty, amount: c.amount, gst_amount: c.gst, total: c.total });
  refresh('/expenses/equipment');
  return ok('Stopped');
}

export async function deleteEquipment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('equipment_logs', { id: optId(fd, 'id') });
  refresh('/expenses/equipment');
  return ok();
}
