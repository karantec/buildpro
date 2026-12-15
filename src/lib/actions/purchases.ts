'use server';

import { redirect } from 'next/navigation';
import { byId, count, find, findOne, insert, remove } from '../db';
import { writer } from '../auth';
import { deleteDocs, saveUpload } from '../files';
import { getCompany, stockBalances } from '../queries';
import { r2, splitGST } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, uniqueError, type ActionState } from './common';

type InLine = {
  description?: string; hsn_sac?: string; material_id?: number | null; project_id?: number | null;
  cost_head?: string; qty?: number; unit?: string; rate?: number; gst_rate?: number;
};
const HEADS = ['Subcontract', 'Equipment', 'Other'];

export async function createBill(_p: ActionState, fd: FormData): Promise<ActionState> {
  const user = await writer();
  if (!user) return fail(NO_WRITE);
  const vendor = await byId<any>('vendors', optId(fd, 'vendor_id'));
  if (!vendor) return fail('Select a vendor.');
  const billNo = str(fd, 'bill_no');
  const billDate = str(fd, 'bill_date');
  const dueDate = str(fd, 'due_date');
  if (!billNo) return fail("Enter the vendor's bill / invoice number.");
  if (!isDate(billDate)) return fail('Enter a valid bill date.');
  if (dueDate && (!isDate(dueDate) || dueDate < billDate)) return fail('Due date must be on or after the bill date.');
  if (await findOne('vendor_bills', { vendor_id: vendor.id, bill_no: billNo })) return fail(`Bill ${billNo} is already recorded for this vendor.`);

  let raw: InLine[];
  try {
    raw = JSON.parse(str(fd, 'lines'));
    if (!Array.isArray(raw)) throw new Error();
  } catch {
    return fail('Line items could not be read. Reload the page and try again.');
  }

  const company = await getCompany();
  const intra = !vendor.state_code || vendor.state_code === company.state_code;
  const lines: any[] = [];
  let cgst = 0, sgst = 0, igst = 0, taxable = 0;
  for (const l of raw) {
    const qty = Number(l.qty) || 0;
    const rate = Number(l.rate) || 0;
    const description = String(l.description ?? '').trim();
    if (!description && !qty && !rate) continue;
    if (!description) return fail('Every line needs a description.');
    if (!(qty > 0)) return fail(`"${description}": quantity must be greater than zero.`);
    if (rate < 0) return fail(`"${description}": rate cannot be negative.`);
    const gstRate = Math.min(28, Math.max(0, Number(l.gst_rate) || 0));
    const materialId = l.material_id ? Number(l.material_id) : null;
    if (materialId && !(await byId('materials', materialId))) return fail(`"${description}": material not found.`);
    const projectId = l.project_id ? Number(l.project_id) : null;
    if (projectId && !(await byId('projects', projectId))) return fail(`"${description}": project not found.`);
    const head = materialId ? 'Material' : HEADS.includes(String(l.cost_head)) ? String(l.cost_head) : 'Other';
    const lineTaxable = r2(qty * rate);
    const g = splitGST(lineTaxable, gstRate, intra);
    taxable += lineTaxable; cgst += g.cgst; sgst += g.sgst; igst += g.igst;
    lines.push({ description, hsn_sac: nul(String(l.hsn_sac ?? '').trim()), material_id: materialId, project_id: projectId, cost_head: head, qty, unit: String(l.unit ?? '').trim() || null, rate, gst_rate: gstRate, taxable: lineTaxable });
  }
  if (!lines.length) return fail('Add at least one line item.');
  taxable = r2(taxable); cgst = r2(cgst); sgst = r2(sgst); igst = r2(igst);
  const total = r2(taxable + cgst + sgst + igst);
  const tdsPct = Math.min(30, Math.max(0, num(fd, 'tds_pct')));
  const tds = r2((taxable * tdsPct) / 100);
  const net = r2(total - tds);

  let id = 0;
  try {
    id = await insert('vendor_bills', {
      vendor_id: vendor.id, bill_no: billNo, bill_date: billDate, due_date: nul(dueDate), itc_eligible: fd.get('itc_eligible') === 'on' ? 1 : 0,
      taxable, cgst, sgst, igst, total, tds_pct: tdsPct, tds_amount: tds, net_payable: net, notes: nul(str(fd, 'notes')), lines,
    });
  } catch (e) {
    return fail(uniqueError(e, `Bill ${billNo} is already recorded for this vendor.`) ?? 'Could not save the bill. Please try again.');
  }
  // Material lines add stock. If this step fails part-way, remove what was written so nothing is half-saved.
  try {
    for (const l of lines)
      if (l.material_id)
        await insert('stock_moves', {
          material_id: l.material_id, project_id: l.project_id, move_date: billDate, type: 'RECEIPT', qty: l.qty, rate: l.rate, gst_rate: l.gst_rate,
          total_amount: r2(l.taxable + (l.taxable * l.gst_rate) / 100), ref_type: 'bill', ref_id: id, transfer_id: null, vendor_name: vendor.name, note: `Bill ${billNo}`,
        });
  } catch (e) {
    console.error(e);
    await remove('stock_moves', { ref_type: 'bill', ref_id: id });
    await remove('vendor_bills', { id });
    return fail('Could not save the bill. Please try again.');
  }
  // Optional scan of the vendor's bill / challan, filed under the first site on the bill.
  const siteId = lines.find((l) => l.project_id)?.project_id ?? null;
  for (const [field, kind] of [['challan', 'CHALLAN'], ['gst_bill', 'GST_BILL']] as const) {
    const err = await saveUpload(fd.get(field), { project_id: siteId, kind, ref_type: 'bill', ref_id: id, uploaded_by: user.name });
    if (err) {
      refresh('/purchases', '/inventory', '/documents');
      return fail(`Bill saved, but a file was not attached: ${err}`);
    }
  }
  refresh('/purchases', '/inventory', '/documents');
  redirect(`/purchases/${id}`);
}

export async function deleteBill(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  if ((await count('vendor_payments', { bill_id: id })) > 0) return fail('Payments are recorded against this bill. Delete those payments first.');
  const moves = await find<any>('stock_moves', { ref_type: 'bill', ref_id: id });
  const mats = [...new Set(moves.map((m) => m.material_id as number))];
  await remove('stock_moves', { ref_type: 'bill', ref_id: id });
  for (const m of mats) {
    if ((await stockBalances(m)).some((b) => b.qty < -1e-9)) {
      for (const mv of moves.filter((x) => x.material_id === m)) await insert('stock_moves', mv);
      return fail('Cannot delete: stock from this bill has already been issued or consumed.');
    }
  }
  await remove('vendor_bills', { id });
  await deleteDocs({ ref_type: 'bill', ref_id: id });
  refresh('/purchases', '/inventory', '/documents');
  redirect('/purchases');
}

export async function addVendorPayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const amount = num(fd, 'amount');
  const date = str(fd, 'pay_date');
  if (!(amount > 0)) return fail('Enter the amount paid.');
  if (!isDate(date)) return fail('Enter a valid date.');
  let vendorId = optId(fd, 'vendor_id');
  const billId = optId(fd, 'bill_id');
  if (billId) {
    const b = await byId<any>('vendor_bills', billId);
    if (!b) return fail('Bill not found.');
    const paid = (await find<any>('vendor_payments', { bill_id: billId })).reduce((s, p) => s + p.amount, 0);
    const bal = r2(b.net_payable - paid);
    if (amount > bal + 0.01) return fail(`Amount exceeds the bill balance of ₹${bal.toLocaleString('en-IN')}.`);
    vendorId = b.vendor_id;
  }
  if (!vendorId || !(await byId('vendors', vendorId))) return fail('Select a vendor.');
  await insert('vendor_payments', { vendor_id: vendorId, bill_id: billId, pay_date: date, amount, mode: str(fd, 'mode') || 'Bank', ref: nul(str(fd, 'ref')), note: nul(str(fd, 'note')) });
  refresh('/purchases', '/vendors');
  return ok('Payment recorded');
}

export async function deleteVendorPayment(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('vendor_payments', { id: optId(fd, 'id') });
  refresh('/purchases', '/vendors');
  return ok();
}
