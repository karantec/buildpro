'use server';

import { redirect } from 'next/navigation';
import { byId, count, find, findOne, insert, remove } from '../db';
import { writer } from '../auth';
import { deleteDocs, saveUpload } from '../files';
import { billedQtyByBoq, clientLedger, getCompany } from '../queries';
import { fyLabel, fyStartYear, r2, splitGST } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, uniqueError, type ActionState } from './common';

type InLine = { boq_item_id?: number | null; description?: string; unit?: string; hsn_sac?: string; this_qty?: number; rate?: number };

export async function createInvoice(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const project = await byId<any>('projects', optId(fd, 'project_id'));
  if (!project) return fail('Select a project.');
  if (!project.client_id) return fail('This project has no client. Edit the project and enter a client first.');
  const client = (await byId<any>('clients', project.client_id))!;
  const invDate = str(fd, 'inv_date');
  const dueDate = str(fd, 'due_date');
  if (!isDate(invDate)) return fail('Enter a valid invoice date.');
  if (dueDate && (!isDate(dueDate) || dueDate < invDate)) return fail('Due date must be on or after the invoice date.');
  const periodFrom = str(fd, 'period_from');
  const periodTo = str(fd, 'period_to');
  if ((periodFrom && !isDate(periodFrom)) || (periodTo && !isDate(periodTo))) return fail('Enter valid period dates.');

  let raw: InLine[];
  try {
    raw = JSON.parse(str(fd, 'lines'));
    if (!Array.isArray(raw)) throw new Error();
  } catch {
    return fail('Line items could not be read. Reload the page and try again.');
  }

  const billed = await billedQtyByBoq(project.id);
  const boq = new Map<number, any>((await find<any>('boq_items', { project_id: project.id })).map((b) => [b.id, b]));
  const allowExcess = fd.get('allow_excess') === 'on';
  const lines: any[] = [];
  for (const l of raw) {
    const qty = Number(l.this_qty) || 0;
    const rate = Number(l.rate) || 0;
    if (qty === 0) continue;
    if (rate < 0) return fail('Rates cannot be negative.');
    if (l.boq_item_id) {
      const b = boq.get(Number(l.boq_item_id));
      if (!b) return fail('A BOQ item in this bill no longer exists.');
      if (qty < 0) return fail(`Item ${b.item_no}: quantity must be positive.`);
      const prev = billed.get(b.id) ?? 0;
      if (!allowExcess && prev + qty > b.quantity + 1e-9)
        return fail(`Item ${b.item_no}: cumulative ${prev + qty} exceeds the BOQ quantity ${b.quantity}. Tick "Allow excess quantity" if this is approved extra work.`);
      lines.push({ boq_item_id: b.id, item_no: b.item_no, description: b.description, hsn_sac: b.hsn_sac ?? null, unit: b.unit, prev_qty: prev, this_qty: qty, rate, amount: r2(qty * rate) });
    } else {
      const description = String(l.description ?? '').trim();
      if (!description) return fail('Every extra line needs a description.');
      lines.push({ boq_item_id: null, item_no: 'EX', description, hsn_sac: nul(String(l.hsn_sac ?? '').trim()), unit: String(l.unit ?? '').trim() || 'LS', prev_qty: 0, this_qty: qty, rate, amount: r2(qty * rate) });
    }
  }
  if (!lines.length) return fail('Enter a quantity for at least one item.');
  const gross = r2(lines.reduce((s, l) => s + l.amount, 0));
  if (!(gross > 0)) return fail('The bill value must be greater than zero.');

  const company = await getCompany();
  const pos = project.state_code || client.state_code || company.state_code;
  const gstRate = Math.min(28, Math.max(0, num(fd, 'gst_rate')));
  const g = splitGST(gross, gstRate, pos === company.state_code);
  const exact = r2(gross + g.total);
  const total = Math.round(exact);
  const roundOff = r2(total - exact);

  const retPct = Math.min(100, Math.max(0, num(fd, 'retention_pct')));
  const tdsPct = Math.min(100, Math.max(0, num(fd, 'tds_pct')));
  const retention = r2((gross * retPct) / 100);
  const tds = r2((gross * tdsPct) / 100);
  const advRec = Math.max(0, num(fd, 'advance_recovery'));
  const other = Math.max(0, num(fd, 'other_deduction'));
  const ledger = await clientLedger(project.id);
  if (advRec > ledger.advance_balance + 0.01) return fail(`Advance recovery exceeds the unadjusted advance balance (₹${ledger.advance_balance.toLocaleString('en-IN')}).`);
  const net = r2(total - retention - advRec - tds - other);
  if (net < 0) return fail('Deductions exceed the invoice value.');

  const raNo = Math.max(1, Math.floor(num(fd, 'ra_no')) || 1);
  const fy = fyLabel(fyStartYear(invDate));
  const prefix = `${company.invoice_prefix}/${fy}/`;
  const existing = (await find<any>('invoices', { inv_no: { $regex: '^' + prefix.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') } })).length;
  let id = 0;
  // The unique index on inv_no protects against two people billing at the same moment; retry with the next number.
  for (let attempt = 0, seq = existing + 1; attempt < 5; attempt++, seq++) {
    const invNo = prefix + String(seq).padStart(3, '0');
    if (await findOne('invoices', { inv_no: invNo })) continue;
    try {
      id = await insert('invoices', {
        project_id: project.id, client_id: client.id, inv_no: invNo, inv_date: invDate, due_date: nul(dueDate), inv_type: str(fd, 'inv_type') === 'FINAL' ? 'FINAL' : 'RA', ra_no: raNo,
        period_from: nul(periodFrom), period_to: nul(periodTo), gross_amount: gross, gst_rate: gstRate, cgst: g.cgst, sgst: g.sgst, igst: g.igst, gst_total: g.total, round_off: roundOff,
        invoice_total: total, retention_pct: retPct, retention_amount: retention, advance_recovery: advRec, tds_pct: tdsPct, tds_amount: tds, other_deduction: other,
        other_deduction_note: nul(str(fd, 'other_deduction_note')), net_payable: net, notes: nul(str(fd, 'notes')), lines,
      });
      break;
    } catch (e) {
      if (!uniqueError(e, 'dup')) {
        console.error(e);
        return fail('Could not save the invoice. Please try again.');
      }
    }
  }
  if (!id) return fail('Could not allocate an invoice number. Please try again.');
  refresh('/billing');
  redirect(`/billing/${id}`);
}

export async function deleteInvoice(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if ((await count('client_receipts', { invoice_id: id })) > 0) return fail('Receipts are recorded against this invoice. Delete those receipts first.');
  await remove('invoices', { id });
  refresh('/billing');
  redirect('/billing');
}

/** Client receipt / advance / retention release, with optional challan and GST bill uploads (kept per project). */
export async function addReceipt(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await writer();
  if (!user) return fail(NO_WRITE);
  const kind = str(fd, 'kind') || 'RECEIPT';
  if (!['RECEIPT', 'ADVANCE', 'RETENTION'].includes(kind)) return fail('Choose a valid receipt type.');
  const amount = num(fd, 'amount');
  const date = str(fd, 'rcpt_date');
  if (!(amount > 0)) return fail('Enter the amount received.');
  if (!isDate(date)) return fail('Enter a valid date.');

  let invoiceId = optId(fd, 'invoice_id');
  let projectId = optId(fd, 'project_id');
  if (invoiceId) {
    const inv = await byId<any>('invoices', invoiceId);
    if (!inv) return fail('Invoice not found.');
    const paid = (await find<any>('client_receipts', { invoice_id: invoiceId, kind: 'RECEIPT' })).reduce((s, r) => s + r.amount, 0);
    if (kind !== 'RECEIPT') invoiceId = null;
    else if (amount > r2(inv.net_payable - paid) + 0.01) return fail(`Amount exceeds the invoice balance of ₹${r2(inv.net_payable - paid).toLocaleString('en-IN')}.`);
    projectId = inv.project_id;
  }
  const project = await byId<any>('projects', projectId);
  if (!project) return fail('Select a project.');
  if (!project.client_id) return fail('This project has no client.');
  if (kind === 'RETENTION') {
    const held = (await clientLedger(project.id)).retention_held;
    if (amount > held + 0.01) return fail(`Retention held is only ₹${held.toLocaleString('en-IN')}.`);
  }
  const id = await insert('client_receipts', {
    project_id: project.id, client_id: project.client_id, invoice_id: invoiceId, rcpt_date: date, amount, kind, mode: str(fd, 'mode') || 'Bank', ref: nul(str(fd, 'ref')), note: nul(str(fd, 'note')),
  });
  for (const [field, dk] of [['challan', 'CHALLAN'], ['gst_bill', 'GST_BILL']] as const) {
    const err = await saveUpload(fd.get(field), { project_id: project.id, kind: dk, ref_type: 'receipt', ref_id: id, uploaded_by: user.name });
    if (err) {
      refresh('/billing', '/documents');
      return fail(`Receipt saved, but a file was not attached: ${err}`);
    }
  }
  refresh('/billing', '/documents');
  return ok('Receipt recorded');
}

export async function deleteReceipt(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  await remove('client_receipts', { id });
  await deleteDocs({ ref_type: 'receipt', ref_id: id });
  refresh('/billing', '/documents');
  return ok();
}
