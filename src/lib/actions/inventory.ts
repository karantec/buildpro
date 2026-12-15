'use server';

import { randomUUID } from 'node:crypto';
import { byId, insert, remove, find } from '../db';
import { writer } from '../auth';
import { deleteDocs, saveUpload } from '../files';
import { stockAt, stockBalances } from '../queries';
import { r2 } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

/** Purchase of material (stock receipt) with GST, total amount and optional challan / GST bill uploads. */
export async function purchaseStock(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await writer();
  if (!user) return fail(NO_WRITE);
  const date = str(fd, 'move_date');
  const materialId = optId(fd, 'material_id');
  const projectId = optId(fd, 'project_id');
  const qty = num(fd, 'qty');
  const rate = num(fd, 'rate');
  const gst = Math.min(28, Math.max(0, num(fd, 'gst_rate')));
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!materialId || !(await byId('materials', materialId))) return fail('Select a material.');
  if (!(qty > 0)) return fail('Quantity must be greater than zero.');
  if (rate < 0) return fail('Rate cannot be negative.');
  if (projectId && !(await byId('projects', projectId))) return fail('Project not found.');

  // Check the files first so a bad upload does not leave a half-saved purchase.
  for (const f of ['challan', 'gst_bill']) {
    const v = fd.get(f);
    if (v && typeof v !== 'string' && v.size > 0 && v.size > 8 * 1024 * 1024) return fail(`"${v.name}" is larger than 8 MB.`);
  }
  const base = r2(qty * rate);
  const id = await insert('stock_moves', {
    material_id: materialId, project_id: projectId, move_date: date, type: 'RECEIPT', qty, rate, gst_rate: gst,
    total_amount: r2(base + (base * gst) / 100), ref_type: 'purchase', ref_id: null, transfer_id: null, vendor_name: nul(str(fd, 'vendor_name')), note: nul(str(fd, 'note')),
  });
  for (const [field, kind] of [['challan', 'CHALLAN'], ['gst_bill', 'GST_BILL']] as const) {
    const err = await saveUpload(fd.get(field), { project_id: projectId, kind, ref_type: 'stock_move', ref_id: id, uploaded_by: user.name });
    if (err) {
      refresh('/inventory', '/documents');
      return fail(`Purchase saved, but a file was not attached: ${err}`);
    }
  }
  refresh('/inventory', '/documents');
  return ok('Purchase recorded');
}

/** Stock movements: issue store → site, consumption at site, return site → store. */
export async function recordMove(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const type = str(fd, 'type');
  const date = str(fd, 'move_date');
  const materialId = optId(fd, 'material_id');
  const projectId = optId(fd, 'project_id');
  const qty = num(fd, 'qty');
  const note = nul(str(fd, 'note'));
  if (!isDate(date)) return fail('Enter a valid date.');
  if (!materialId || !(await byId('materials', materialId))) return fail('Select a material.');
  if (!(qty > 0)) return fail('Quantity must be greater than zero.');
  if (!projectId) return fail('Select the site.');
  if (!(await byId('projects', projectId))) return fail('Project not found.');

  const base = { material_id: materialId, move_date: date, note, gst_rate: 0, total_amount: 0 };
  if (type === 'ISSUE') {
    const store = await stockAt(materialId, null);
    if (qty > store.qty + 1e-9) return fail(`Only ${store.qty} available in the central store.`);
    const rate = r2(store.avg);
    const tid = randomUUID();
    await insert('stock_moves', { ...base, project_id: null, type: 'ISSUE_OUT', qty: -qty, rate, transfer_id: tid });
    await insert('stock_moves', { ...base, project_id: projectId, type: 'ISSUE_IN', qty, rate, transfer_id: tid });
    refresh('/inventory');
    return ok('Issued to site');
  }
  if (type === 'CONSUME') {
    const site = await stockAt(materialId, projectId);
    if (qty > site.qty + 1e-9) return fail(`Only ${site.qty} available at this site.`);
    await insert('stock_moves', { ...base, project_id: projectId, type: 'CONSUMED', qty: -qty, rate: r2(site.avg) });
    refresh('/inventory');
    return ok('Consumption recorded');
  }
  if (type === 'RETURN') {
    const site = await stockAt(materialId, projectId);
    if (qty > site.qty + 1e-9) return fail(`Only ${site.qty} available at this site.`);
    const rate = r2(site.avg);
    const tid = randomUUID();
    await insert('stock_moves', { ...base, project_id: projectId, type: 'RETURN_OUT', qty: -qty, rate, transfer_id: tid });
    await insert('stock_moves', { ...base, project_id: null, type: 'RETURN_IN', qty, rate, transfer_id: tid });
    refresh('/inventory');
    return ok('Returned to store');
  }
  return fail('Choose a movement type.');
}

export async function deleteMove(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const m = await byId<any>('stock_moves', id);
  if (!m) return fail('Entry not found.');
  if (m.ref_type === 'bill') return fail('This stock came from a vendor bill. Delete the bill to remove it.');
  const backup = m.transfer_id ? await find<any>('stock_moves', { transfer_id: m.transfer_id }) : [m];
  await remove('stock_moves', m.transfer_id ? { transfer_id: m.transfer_id } : { id: m.id });
  if ((await stockBalances(m.material_id)).some((b) => b.qty < -1e-9)) {
    // Put the entries back: later issues/consumption depend on them.
    for (const b of backup) await insert('stock_moves', { ...b, id: undefined, created_at: b.created_at }).catch(() => undefined);
    return fail('Cannot delete: later issues/consumption depend on this entry (stock would go negative).');
  }
  await deleteDocs({ ref_type: 'stock_move', ref_id: m.id });
  refresh('/inventory', '/documents');
  return ok();
}
