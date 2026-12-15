'use server';

import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { getCompany } from '../queries';
import { r2, splitGST } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

export async function saveExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const date = str(fd, 'exp_date');
  const description = str(fd, 'description');
  const category = str(fd, 'category');
  const amount = num(fd, 'amount');
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!description || !category) return fail('Category and description are required.');
  if (!(amount > 0)) return fail('Enter the expense amount (before GST).');
  const projectId = optId(fd, 'project_id');
  if (projectId && !(await byId('projects', projectId))) return fail('Project not found.');
  const vendorId = optId(fd, 'vendor_id');
  const vendor = vendorId ? await byId<any>('vendors', vendorId) : null;
  const gstRate = Math.min(28, Math.max(0, num(fd, 'gst_rate')));
  const intra = !vendor?.state_code || vendor.state_code === (await getCompany()).state_code;
  const g = splitGST(amount, gstRate, intra);
  const id = optId(fd, 'id');
  const p = {
    project_id: projectId, exp_date: date, category, description, vendor_id: vendorId, amount, gst_rate: gstRate, cgst: g.cgst, sgst: g.sgst, igst: g.igst,
    total: r2(amount + g.total), itc_eligible: fd.get('itc_eligible') === 'on' && gstRate > 0 ? 1 : 0, paid_mode: str(fd, 'paid_mode') || 'Cash', ref: nul(str(fd, 'ref')),
  };
  if (id) await updateOne('expenses', id, p);
  else await insert('expenses', p);
  refresh('/expenses');
  return ok(id ? 'Expense updated' : 'Expense added');
}

export async function deleteExpense(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('expenses', { id: optId(fd, 'id') });
  refresh('/expenses');
  return ok();
}
