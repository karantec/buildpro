'use server';

import { redirect } from 'next/navigation';
import { byId, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { checkTaxIds } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, optId, refresh, str, type ActionState } from './common';

type InLine = { material_name?: string; hsn?: string; unit?: string; qty?: number; rate?: number };

/** One quotation = one agency's offer for one work: agency name + address + GSTIN, GST %, and material lines with rates. */
export async function saveQuotation(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const work = str(fd, 'work_name');
  const quoteName = str(fd, 'quote_name');
  if (!work) return fail('Enter the work this quotation is for.');
  if (!quoteName) return fail('Enter the quotation name.');
  const vendor = await byId<any>('vendors', optId(fd, 'vendor_id'));
  const agency = str(fd, 'agency_name') || vendor?.name || '';
  if (!agency) return fail('Enter the agency name.');
  const gstin = (str(fd, 'agency_gstin') || vendor?.gstin || '').toUpperCase();
  const taxErr = checkTaxIds(gstin, '');
  if (taxErr) return fail(taxErr);
  const date = str(fd, 'quote_date');
  const valid = str(fd, 'valid_until');
  if (!isDate(date)) return fail('Enter a valid quotation date.');
  if (valid && (!isDate(valid) || valid < date)) return fail('"Valid until" must be on or after the quotation date.');
  const projectId = optId(fd, 'project_id');
  if (projectId && !(await byId('projects', projectId))) return fail('Project not found.');

  let raw: InLine[];
  try {
    raw = JSON.parse(str(fd, 'lines'));
    if (!Array.isArray(raw)) throw new Error();
  } catch {
    return fail('Items could not be read. Reload the page and try again.');
  }
  const lines = [];
  for (const l of raw) {
    const name = String(l.material_name ?? '').trim();
    const qty = Number(l.qty) || 0;
    const rate = Number(l.rate) || 0;
    if (!name && !rate) continue;
    if (!name) return fail('Every line needs a material name.');
    if (rate < 0 || qty < 0) return fail(`"${name}": quantity and rate cannot be negative.`);
    lines.push({ material_name: name, hsn: nul(String(l.hsn ?? '').trim()), unit: String(l.unit ?? '').trim() || 'Nos', qty: qty || 1, rate });
  }
  if (!lines.length) return fail('Add at least one material with its rate.');

  const doc = {
    work_name: work, quote_name: quoteName, project_id: projectId, vendor_id: vendor?.id ?? null, agency_name: agency,
    agency_address: nul(str(fd, 'agency_address') || vendor?.address || ''), agency_gstin: nul(gstin),
    state_code: nul(str(fd, 'state_code') || (gstin ? gstin.slice(0, 2) : vendor?.state_code ?? '')), gst_rate: Math.min(28, Math.max(0, num(fd, 'gst_rate'))),
    quote_date: date, valid_until: nul(valid), status: str(fd, 'status') || 'Received', notes: nul(str(fd, 'notes')), lines,
  };
  let qid = id;
  if (id) await updateOne('quotations', id, doc);
  else qid = await insert('quotations', doc);
  refresh('/quotations');
  redirect(`/quotations/${qid}`);
}

export async function setQuotationStatus(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const status = str(fd, 'status');
  if (!id || !['Received', 'Accepted', 'Rejected'].includes(status)) return fail('Invalid status.');
  await updateOne('quotations', id, { status });
  refresh('/quotations');
  return { ok: `Marked ${status}` };
}

export async function deleteQuotation(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('quotations', { id: optId(fd, 'id') });
  refresh('/quotations');
  redirect('/quotations');
}
