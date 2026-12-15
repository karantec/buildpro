'use server';

import { find, insert, remove, updateOne, byId } from '../db';
import { writer } from '../auth';
import { fail, NO_WRITE, nul, num, ok, optId, refresh, str, type ActionState } from './common';

export async function saveBoqItem(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Project not found.');
  const itemNo = str(fd, 'item_no');
  const description = str(fd, 'description');
  if (!itemNo || !description) return fail('Item no. and description are required.');
  const quantity = num(fd, 'quantity');
  const unitRate = num(fd, 'unit_rate');
  const labourRate = num(fd, 'labour_rate');
  const clientRate = num(fd, 'client_rate');
  if ([quantity, unitRate, labourRate, clientRate].some((v) => v < 0)) return fail('Quantity and rates cannot be negative.');
  const p = {
    project_id: projectId, item_no: itemNo, description, hsn_sac: nul(str(fd, 'hsn_sac')), unit: str(fd, 'unit') || 'Nos',
    quantity, unit_rate: unitRate, labour_rate: labourRate, client_rate: clientRate,
  };
  if (id) {
    await updateOne('boq_items', id, p);
  } else {
    const items = await find<any>('boq_items', { project_id: projectId });
    await insert('boq_items', { ...p, sort: Math.max(0, ...items.map((i) => i.sort ?? 0)) + 1 });
  }
  refresh(`/projects/${projectId}/boq`);
  return ok(id ? 'Item updated' : 'Item added');
}

export async function deleteBoqItem(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const row = await byId<any>('boq_items', id);
  if (!row) return ok();
  const billed = (await find<any>('invoices', { project_id: row.project_id })).some((i) => (i.lines ?? []).some((l: any) => l.boq_item_id === id));
  if (billed) return fail('This item has been billed in an invoice and cannot be deleted.');
  await remove('boq_items', { id });
  refresh(`/projects/${row.project_id}/boq`);
  return ok();
}

/** Bulk import: one item per line, columns separated by TAB (paste from Excel) or comma.
 *  item_no, description, unit, quantity, unit_rate, labour_rate [, client_rate [, hsn_sac]] */
export async function importBoq(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const projectId = optId(fd, 'project_id');
  if (!projectId || !(await byId('projects', projectId))) return fail('Project not found.');
  const text = str(fd, 'rows');
  if (!text) return fail('Paste some rows to import.');
  const rows: any[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const c = (line.includes('\t') ? line.split('\t') : line.split(',')).map((x) => x.trim());
    const n = (v?: string) => Number((v ?? '').replace(/,/g, '') || 0);
    if (i === 0 && Number.isNaN(Number((c[3] ?? '').replace(/,/g, '')))) return; // header row
    const qty = n(c[3]);
    if (c.length < 4 || !c[0] || !c[1] || Number.isNaN(qty) || [c[4], c[5], c[6]].some((v) => v && Number.isNaN(n(v)))) {
      errors.push(`Line ${i + 1}`);
      return;
    }
    rows.push({ item_no: c[0], description: c[1], unit: c[2] || 'Nos', quantity: qty, unit_rate: n(c[4]), labour_rate: n(c[5]), client_rate: n(c[6]), hsn_sac: c[7] || null });
  });
  if (errors.length) return fail(`Could not read: ${errors.slice(0, 6).join(', ')}. Expected: item no, description, unit, qty, rate, labour rate.`);
  if (!rows.length) return fail('No valid rows found.');
  const existing = await find<any>('boq_items', { project_id: projectId });
  let sort = Math.max(0, ...existing.map((i) => i.sort ?? 0));
  for (const r of rows) await insert('boq_items', { ...r, project_id: projectId, sort: ++sort });
  refresh(`/projects/${projectId}/boq`);
  return ok(`Imported ${rows.length} item${rows.length > 1 ? 's' : ''}`);
}

export async function copyBoq(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const to = optId(fd, 'project_id');
  const from = optId(fd, 'from_project');
  if (!to || !from || to === from) return fail('Choose a different project to copy from.');
  const rows = (await find<any>('boq_items', { project_id: from })).sort((a, b) => a.sort - b.sort);
  if (!rows.length) return fail('The selected project has no BOQ items.');
  const existing = await find<any>('boq_items', { project_id: to });
  let sort = Math.max(0, ...existing.map((i) => i.sort ?? 0));
  for (const r of rows) {
    const { id: _id, created_at: _c, ...rest } = r;
    void _id; void _c;
    await insert('boq_items', { ...rest, project_id: to, sort: ++sort });
  }
  refresh(`/projects/${to}/boq`);
  return ok(`Copied ${rows.length} items`);
}
