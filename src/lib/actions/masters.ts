'use server';

import { redirect } from 'next/navigation';
import { byId, count, find, findOne, insert, remove, saveCompanyDoc, updateOne } from '../db';
import { adminOnly, hashPassword, requireUser, verifyPassword, writer } from '../auth';
import { checkTaxIds, r2 } from '../utils';
import { fail, isDate, nul, NO_WRITE, num, ok, optId, refresh, str, uniqueError, type ActionState } from './common';

/* ---------------- Company ---------------- */
export async function saveCompany(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await adminOnly())) return fail('Only administrators can change company settings.');
  const name = str(fd, 'name');
  if (!name) return fail('Company name is required.');
  const gstin = str(fd, 'gstin').toUpperCase();
  const pan = str(fd, 'pan').toUpperCase();
  const e = checkTaxIds(gstin, pan);
  if (e) return fail(e);
  const state = str(fd, 'state_code') || gstin.slice(0, 2);
  if (!state) return fail('Select the state your company is registered in (needed to split CGST/SGST vs IGST).');
  const prefix = str(fd, 'invoice_prefix').replace(/[^A-Za-z0-9-]/g, '').toUpperCase() || 'INV';
  await saveCompanyDoc({
    name, gstin: nul(gstin), pan: nul(pan), address: nul(str(fd, 'address')), state_code: state, phone: nul(str(fd, 'phone')),
    email: nul(str(fd, 'email')), bank_name: nul(str(fd, 'bank_name')), bank_account: nul(str(fd, 'bank_account')),
    bank_ifsc: nul(str(fd, 'bank_ifsc').toUpperCase()), invoice_prefix: prefix, terms: nul(str(fd, 'terms')),
  });
  refresh('/settings');
  return ok('Company settings saved');
}

/* ---------------- Users ---------------- */
export async function saveUser(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await adminOnly();
  if (!me) return fail('Only administrators can manage users.');
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  const email = str(fd, 'email').toLowerCase();
  const role = str(fd, 'role');
  const password = String(fd.get('password') ?? '');
  const active = fd.get('active') === 'on' ? 1 : 0;
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return fail('Enter a name and a valid email.');
  if (!['admin', 'manager', 'viewer'].includes(role)) return fail('Choose a valid role.');
  if (!id && password.length < 8) return fail('Password must be at least 8 characters.');
  if (id && password && password.length < 8) return fail('Password must be at least 8 characters.');
  if (id === me.id && (role !== 'admin' || !active)) return fail('You cannot remove your own admin access.');
  const clash = await findOne<{ id: number }>('users', { email });
  if (clash && clash.id !== id) return fail('A user with this email already exists.');
  try {
    if (id) {
      const set: Record<string, unknown> = { name, email, role, active };
      if (password) set.password_hash = await hashPassword(password);
      await updateOne('users', id, set);
    } else {
      await insert('users', { name, email, role, active, password_hash: await hashPassword(password) });
    }
  } catch (e) {
    return fail(uniqueError(e, 'A user with this email already exists.') ?? 'Could not save user.');
  }
  refresh('/settings');
  if (id) redirect('/settings');
  return ok('User added');
}

export async function deleteUser(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await adminOnly();
  if (!me) return fail('Only administrators can manage users.');
  const id = optId(fd, 'id');
  if (!id || id === me.id) return fail('You cannot delete your own account.');
  await remove('users', { id });
  refresh('/settings');
  return ok();
}

export async function changePassword(_p: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireUser();
  const cur = String(fd.get('current') ?? '');
  const next = String(fd.get('next') ?? '');
  const row = await byId<{ password_hash: string }>('users', me.id);
  if (!row || !(await verifyPassword(cur, row.password_hash))) return fail('Current password is incorrect.');
  if (next.length < 8) return fail('New password must be at least 8 characters.');
  await updateOne('users', me.id, { password_hash: await hashPassword(next) });
  return ok('Password changed');
}

/* ---------------- Clients ---------------- */
export async function saveClient(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  if (!name) return fail('Client name is required.');
  const gstin = str(fd, 'gstin').toUpperCase();
  const pan = str(fd, 'pan').toUpperCase();
  const e = checkTaxIds(gstin, pan);
  if (e) return fail(e);
  const state = str(fd, 'state_code') || (gstin ? gstin.slice(0, 2) : '');
  const p = {
    name, gstin: nul(gstin), pan: nul(pan), address: nul(str(fd, 'address')), state_code: nul(state),
    contact_person: nul(str(fd, 'contact_person')), phone: nul(str(fd, 'phone')), email: nul(str(fd, 'email')),
  };
  if (id) {
    await updateOne('clients', id, p);
    refresh('/clients');
    redirect('/clients');
  }
  await insert('clients', p);
  refresh('/clients');
  return ok('Client added');
}

export async function deleteClient(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if ((await count('projects', { client_id: id })) + (await count('invoices', { client_id: id })) > 0)
    return fail('This client is used by projects or invoices and cannot be deleted.');
  await remove('clients', { id });
  refresh('/clients');
  return ok();
}

/* ---------------- Vendors & subcontractors ---------------- */
export async function saveVendor(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  if (!name) return fail('Vendor name is required.');
  const gstin = str(fd, 'gstin').toUpperCase();
  const pan = str(fd, 'pan').toUpperCase();
  const e = checkTaxIds(gstin, pan);
  if (e) return fail(e);
  const state = str(fd, 'state_code') || (gstin ? gstin.slice(0, 2) : '');
  const tds = num(fd, 'tds_pct');
  if (tds < 0 || tds > 30) return fail('TDS % must be between 0 and 30.');
  const p = {
    name, category: str(fd, 'category') || 'Material Supplier', gstin: nul(gstin), pan: nul(pan),
    address: nul(str(fd, 'address')), state_code: nul(state), phone: nul(str(fd, 'phone')), email: nul(str(fd, 'email')), tds_pct: tds,
  };
  if (id) {
    await updateOne('vendors', id, p);
    refresh('/vendors');
    redirect('/vendors');
  }
  await insert('vendors', p);
  refresh('/vendors');
  return ok('Vendor added');
}

export async function deleteVendor(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if ((await count('vendor_bills', { vendor_id: id })) + (await count('vendor_payments', { vendor_id: id })) + (await count('equipment_logs', { vendor_id: id })) > 0)
    return fail('This vendor has bills, payments or equipment records and cannot be deleted.');
  await remove('vendors', { id });
  refresh('/vendors');
  return ok();
}

/* ---------------- Materials ---------------- */
export async function saveMaterial(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  if (!name) return fail('Material name is required.');
  const rate = num(fd, 'rate');
  if (rate < 0) return fail('Rate cannot be negative.');
  const p = {
    name, category: str(fd, 'category') || 'General', unit: str(fd, 'unit') || 'Nos', hsn: nul(str(fd, 'hsn')),
    gst_rate: num(fd, 'gst_rate'), min_stock: num(fd, 'min_stock'), rate,
  };
  const clash = await findOne<{ id: number }>('materials', { name });
  if (clash && clash.id !== id) return fail('A material with this name already exists.');
  if (id) await updateOne('materials', id, p);
  else await insert('materials', p);
  refresh('/inventory');
  if (id) redirect('/inventory/materials');
  return ok('Material added');
}

export async function deleteMaterial(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const inBills = (await find<any>('vendor_bills')).some((b) => (b.lines ?? []).some((l: any) => l.material_id === id));
  if ((await count('stock_moves', { material_id: id })) > 0 || inBills) return fail('This material has stock movements or bills and cannot be deleted.');
  await remove('materials', { id });
  refresh('/inventory');
  return ok();
}

/* ---------------- Projects ---------------- */
/** Finds a client by name (case-insensitive) or creates one, so a project can be started by just typing the name. */
async function resolveClient(name: string): Promise<number | null> {
  if (!name) return null;
  const hit = (await find<any>('clients')).find((c) => c.name.toLowerCase() === name.toLowerCase());
  if (hit) return hit.id;
  return insert('clients', { name });
}

export async function saveProject(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  if (!name) return fail('Project name is required.');
  let code = str(fd, 'code').toUpperCase();
  if (!code) {
    const all = await find<{ id: number }>('projects');
    code = `PRJ-${String(Math.max(0, ...all.map((p) => p.id)) + 1).padStart(3, '0')}`;
  }
  const start = str(fd, 'start_date');
  const end = str(fd, 'end_date');
  if ((start && !isDate(start)) || (end && !isDate(end))) return fail('Enter valid dates.');
  if (start && end && end < start) return fail('End date cannot be before the start date.');
  const status = str(fd, 'status');
  if (!['Planning', 'Active', 'On Hold', 'Completed'].includes(status)) return fail('Choose a valid status.');
  const clash = await findOne<{ id: number }>('projects', { code });
  if (clash && clash.id !== id) return fail('A project with this code already exists.');
  const pct = (k: string) => Math.min(100, Math.max(0, num(fd, k)));
  const p = {
    code, name, client_id: await resolveClient(str(fd, 'client_name')), location: nul(str(fd, 'location')), state_code: nul(str(fd, 'state_code')),
    start_date: nul(start), end_date: nul(end), contract_value: Math.max(0, num(fd, 'contract_value')), other_budget: Math.max(0, num(fd, 'other_budget')),
    status, gst_rate: pct('gst_rate'), retention_pct: pct('retention_pct'), tds_pct: pct('tds_pct'), advance_recovery_pct: pct('advance_recovery_pct'), notes: nul(str(fd, 'notes')),
  };
  let pid = id;
  try {
    if (id) await updateOne('projects', id, p);
    else pid = await insert('projects', p);
  } catch (e) {
    return fail(uniqueError(e, 'A project with this code already exists.') ?? 'Could not save project.');
  }
  refresh('/projects');
  redirect(`/projects/${pid}`);
}

export async function deleteProject(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if (!id) return fail('Project not found.');
  const bills = await find<any>('vendor_bills');
  const used =
    (await Promise.all(['invoices', 'client_receipts', 'stock_moves', 'attendance', 'expenses', 'labour_advances', 'equipment_logs', 'documents'].map((c) => count(c, { project_id: id }))))
      .reduce((a, b) => a + b, 0) + bills.filter((b) => (b.lines ?? []).some((l: any) => l.project_id === id)).length;
  if (used > 0) return fail('This project has transactions. Mark it as Completed instead of deleting it.');
  await remove('boq_items', { project_id: id });
  await remove('projects', { id });
  refresh('/projects');
  redirect('/projects');
}

/* ---------------- Workers ---------------- */
/** Wage can be typed as a full-day or a half-day rate; the other is worked out from the half-day share (default 50%). */
export async function saveWorker(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const name = str(fd, 'name');
  if (!name) return fail('Worker name is required.');
  const entered = num(fd, 'wage_amount');
  if (entered <= 0) return fail('Enter the wage rate.');
  const halfPct = Math.min(100, Math.max(1, num(fd, 'half_pct') || 50));
  const basis = str(fd, 'wage_basis') === 'HALF' ? 'HALF' : 'FULL';
  const daily = basis === 'FULL' ? entered : r2((entered * 100) / halfPct);
  const half = basis === 'HALF' ? entered : r2((entered * halfPct) / 100);
  const p = {
    name, trade: str(fd, 'trade') || 'Helper', daily_wage: daily, half_day_wage: half, ot_rate: Math.max(0, num(fd, 'ot_rate')),
    phone: nul(str(fd, 'phone')), active: fd.get('active') === 'on' || !id ? 1 : 0, joined_on: nul(str(fd, 'joined_on')),
  };
  if (id) {
    await updateOne('workers', id, p);
    refresh('/labour');
    redirect('/labour/workers');
  }
  await insert('workers', p);
  refresh('/labour');
  return ok('Worker added');
}

export async function deleteWorker(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const n = (await Promise.all(['attendance', 'wage_payments', 'labour_advances'].map((c) => count(c, { worker_id: id })))).reduce((a, b) => a + b, 0);
  if (n > 0) return fail('This worker has attendance or payment history. Mark them inactive instead.');
  await remove('workers', { id });
  refresh('/labour');
  return ok();
}
