'use server';

import { redirect } from 'next/navigation';
import { byId, find, findOne, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { rankBidders } from '../utils';
import { MEMO_DEFAULTS, PAYMENT_DURATIONS, QUALIFICATIONS, RATE_TYPES, memoOfPayment, tenderValue } from '../tenderMemo';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, uniqueError, type ActionState } from './common';

const STATUSES = ['Draft', 'Submitted', 'Opened', 'Won', 'Lost', 'Cancelled'];
const EMD_KEEP = ['Paid', 'Adjusted', 'Forfeited'];

export async function saveTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const tenderNo = str(fd, 'tender_no');
  const name = str(fd, 'name');
  if (!tenderNo || !name) return fail('Tender number and name are required.');

  const qualification = str(fd, 'qualification') || 'Pending';
  if (!QUALIFICATIONS.some((q) => q.value === qualification)) return fail('Invalid qualification.');
  // Disqualified: only the EMD refund applies. APG, work order, settlement and memo are cleared.
  const dq = qualification === 'Disqualified';
  const existing = id ? await byId<any>('tenders', id) : null;
  const m = (k: string) => Math.max(0, num(fd, k));
  const mm = (k: string) => (dq ? 0 : m(k));
  const only = (k: string) => (dq ? '' : str(fd, k));

  const dates: Record<string, string> = {
    submission_date: str(fd, 'submission_date'), opening_date: str(fd, 'opening_date'), emd_date: dq ? '' : str(fd, 'emd_date'), refund_date: dq ? str(fd, 'refund_date') : '',
    apg_date: only('apg_date'), work_order_date: only('work_order_date'), start_date: only('start_date'), expiry_date: only('expiry_date'),
    emd_settlement_date: only('emd_settlement_date'), apg_settlement_date: only('apg_settlement_date'),
    extension_withdrawal_date: only('extension_withdrawal_date'),
  };
  for (const v of Object.values(dates)) if (v && !isDate(v)) return fail('Enter valid dates.');
  if (dates.start_date && dates.expiry_date && dates.expiry_date < dates.start_date) return fail('Expiry date must be on or after the start date.');
  if (dates.work_order_date && dates.start_date && dates.start_date < dates.work_order_date) return fail('Start date cannot be before the work order date.');

  const rateType = str(fd, 'rate_type') || 'At Par';
  if (!(RATE_TYPES as readonly string[]).includes(rateType)) return fail('Select Above, Below or At Par.');
  const ratePct = rateType === 'At Par' ? 0 : num(fd, 'rate_pct');
  if (ratePct < 0 || (rateType === 'Below' && ratePct > 100)) return fail('Enter a valid percentage.');
  const estimated = m('estimated_cost');
  const knownEmd = existing?.emd_amount ?? 0; // when Disqualified the EMD box is hidden, so the saved EMD is used

  // EMD and APG share the same fields
  const emd = m('emd_amount');
  const apg = mm('apg_amount');
  const keep = (k: string, amount: number) => (amount <= 0 ? 'None' : EMD_KEEP.includes(str(fd, k)) ? str(fd, k) : 'Paid');

  // LOE: no refund at all. Disqualified: EMD refund allowed.
  let loeValue = 0, refundAmt = 0, refundDate: string | null = null;
  if (qualification === 'LOE') {
    loeValue = m('loe_value');
    if (!(loeValue > 0)) return fail('Enter the LOE value.');
    if (num(fd, 'refund_amount') > 0) return fail('Refund is not possible once the tender is qualified (LOE).');
  } else if (dq) {
    refundAmt = m('refund_amount');
    if (knownEmd > 0 && refundAmt > knownEmd) return fail('Refund amount cannot be more than the EMD.');
    if (refundAmt > 0 && !dates.refund_date) return fail('Enter the refund date.');
    refundDate = refundAmt > 0 ? dates.refund_date : null;
  }
  const emdStatus = refundAmt > 0 && knownEmd > 0 ? 'Refunded' : keep('emd_status', emd);

  const extension = mm('extension_time_amount');
  const withdrawal = mm('extension_withdrawal_amount');
  if (withdrawal > extension) return fail('Withdrawal amount cannot be more than the extension amount.');
  if (withdrawal > 0 && !dates.extension_withdrawal_date) return fail('Enter the withdrawal date.');

  const duration = only('payment_duration');
  if (duration && !(PAYMENT_DURATIONS as readonly string[]).includes(duration)) return fail('Select a valid payment duration.');

  const mbBook = mm('mb_book_amount');
  const pct = (k: keyof typeof MEMO_DEFAULTS) => (dq || str(fd, `memo_${k}`) === '' ? MEMO_DEFAULTS[k] : Math.min(100, Math.max(0, num(fd, `memo_${k}`))));
  const memo = {
    sd_pct: pct('sd_pct'), it_pct: pct('it_pct'), cgst_pct: pct('cgst_pct'), sgst_pct: pct('sgst_pct'), cess_pct: pct('cess_pct'),
    s_fee: mm('memo_s_fee'), royalty: mm('memo_royalty'),
  };
  const calc = memoOfPayment(mbBook, memo);
  if (mbBook > 0 && calc.byCheque < 0) return fail('Memo deductions are more than the MB Book Amount.');

  const clash = await findOne<{ id: number }>('tenders', { tender_no: tenderNo });
  if (clash && clash.id !== id) return fail('A tender with this number already exists.');

  const p = {
    tender_no: tenderNo, name, department: nul(str(fd, 'department')), location: nul(str(fd, 'location')),
    agency_name: nul(str(fd, 'agency_name')), agency_address: nul(str(fd, 'agency_address')),
    qualification, loe_value: loeValue, refund_amount: refundAmt, refund_date: refundDate, emd_refund_date: refundDate,
    apg_amount: apg, apg_mode: dq ? null : nul(str(fd, 'apg_mode')), apg_ref: dq ? null : nul(str(fd, 'apg_ref')), apg_date: nul(dates.apg_date), apg_status: keep('apg_status', apg),
    work_order_no: dq ? null : nul(str(fd, 'work_order_no')), work_order_date: nul(dates.work_order_date), start_date: nul(dates.start_date), expiry_date: nul(dates.expiry_date),
    payment_duration: nul(duration),
    emd_settlement_date: nul(dates.emd_settlement_date), emd_settlement_amount: mm('emd_settlement_amount'),
    apg_settlement_date: nul(dates.apg_settlement_date), apg_settlement_amount: mm('apg_settlement_amount'),
    mb_book_amount: mbBook, memo, by_cheque: calc.byCheque, extension_time_amount: extension,
    extension_withdrawal_date: nul(dates.extension_withdrawal_date), extension_withdrawal_amount: withdrawal,
    submission_date: nul(dates.submission_date), opening_date: nul(dates.opening_date),
  };
  // Disqualified: the rate, EMD and notes boxes are hidden, so keep whatever was saved before.
  const rateEmd = dq
    ? (refundAmt > 0 && knownEmd > 0 ? { emd_status: 'Refunded' } : {})
    : {
        estimated_cost: estimated, rate_type: rateType, rate_pct: ratePct, tender_value: tenderValue(estimated, rateType, ratePct),
        emd_amount: emd, emd_mode: nul(str(fd, 'emd_mode')), emd_ref: nul(str(fd, 'emd_ref')), emd_date: nul(dates.emd_date), emd_status: emdStatus,
        notes: nul(str(fd, 'notes')),
      };
  const defaults = { estimated_cost: 0, rate_type: 'At Par', rate_pct: 0, tender_value: 0, emd_amount: 0, emd_status: 'None', notes: null };
  let tid = id;
  try {
    if (id) await updateOne('tenders', id, { ...p, ...rateEmd });
    else tid = await insert('tenders', { ...defaults, ...p, ...rateEmd, our_quote: 0, status: 'Draft', project_id: null, bidders: [] });
  } catch (e) {
    return fail(uniqueError(e, 'A tender with this number already exists.') ?? 'Could not save the tender.');
  }
  refresh('/tenders');
  redirect(`/tenders/${tid}`);
}

export async function deleteTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  await remove('tenders', { id: optId(fd, 'id') });
  refresh('/tenders');
  redirect('/tenders');
}

/** Adds a bidder to the tender with the amount they quoted and the security money (EMD) they deposited. */
export async function addBidder(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const tender = await byId<any>('tenders', optId(fd, 'tender_id'));
  if (!tender) return fail('Tender not found.');
  const name = str(fd, 'bidder_name');
  const amount = num(fd, 'quoted_amount');
  if (!name) return fail('Enter the bidder name.');
  if (!(amount > 0)) return fail('Enter the quoted amount.');
  const security = Math.max(0, num(fd, 'security_money'));
  const bidders: any[] = tender.bidders ?? [];
  if (bidders.some((b) => b.bidder_name.toLowerCase() === name.toLowerCase())) return fail('This bidder is already in the list. Remove it first to change the quote.');
  const isOurs = fd.get('is_ours') === 'on';
  if (isOurs && bidders.some((b) => b.is_ours)) return fail('Your own bid is already entered.');
  const next = [...bidders, { id: Math.max(0, ...bidders.map((b) => b.id)) + 1, bidder_name: name, quoted_amount: amount, security_money: security, security_ref: nul(str(fd, 'security_ref')), is_ours: isOurs ? 1 : 0, note: nul(str(fd, 'note')) }];
  await updateOne('tenders', tender.id, { bidders: next, ...(isOurs ? { our_quote: amount } : {}) });
  refresh(`/tenders/${tender.id}`);
  const rank = rankBidders(next).find((b) => b.bidder_name === name)!.rank;
  return ok(`${name} added — currently L${rank}`);
}

export async function removeBidder(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const tender = await byId<any>('tenders', optId(fd, 'tender_id'));
  const bid = optId(fd, 'id');
  if (!tender) return fail('Tender not found.');
  const gone = (tender.bidders ?? []).find((b: any) => b.id === bid);
  await updateOne('tenders', tender.id, { bidders: (tender.bidders ?? []).filter((b: any) => b.id !== bid), ...(gone?.is_ours ? { our_quote: 0 } : {}) });
  refresh(`/tenders/${tender.id}`);
  return ok();
}

export async function setTenderStatus(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const status = str(fd, 'status');
  if (!id || !STATUSES.includes(status)) return fail('Invalid status.');
  await updateOne('tenders', id, { status });
  refresh(`/tenders/${id}`);
  return ok(`Status: ${status}`);
}

/** Closes the tender using the bid ranking: Won if we are L1, otherwise Lost. */
export async function awardTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const t = await byId<any>('tenders', optId(fd, 'id'));
  if (!t) return fail('Tender not found.');
  const ranked = rankBidders<any>(t.bidders ?? []);
  if (!ranked.length) return fail('Add the bidders and their quoted amounts first.');
  const l1 = ranked[0];
  await updateOne('tenders', t.id, { status: l1.is_ours ? 'Won' : 'Lost', awarded_to: l1.bidder_name, awarded_amount: l1.quoted_amount });
  refresh(`/tenders/${t.id}`);
  return ok(l1.is_ours ? 'We are L1 — tender marked Won' : `${l1.bidder_name} is L1 — tender marked Lost`);
}

/** Won tender → new project. Contract value = the L1 amount. */
export async function convertTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const t = await byId<any>('tenders', optId(fd, 'id'));
  if (!t) return fail('Tender not found.');
  if (t.status !== 'Won') return fail('Only a Won tender can be converted to a project.');
  if (t.project_id) redirect(`/projects/${t.project_id}`);
  const clientName = t.agency_name || t.department;
  let clientId: number | null = null;
  if (clientName) {
    const hit = (await find<any>('clients')).find((c) => c.name.toLowerCase() === clientName.toLowerCase());
    clientId = hit ? hit.id : await insert('clients', { name: clientName, address: t.agency_address ?? null });
  }
  const code = `PRJ-${String(Math.max(0, ...(await find<any>('projects')).map((p) => p.id)) + 1).padStart(3, '0')}`;
  const pid = await insert('projects', {
    code, name: t.name, client_id: clientId, location: t.location, state_code: null, start_date: t.start_date ?? null, end_date: t.expiry_date ?? null,
    contract_value: t.awarded_amount ?? (t.our_quote || t.tender_value || 0),
    other_budget: 0, status: 'Planning', gst_rate: 18, retention_pct: 5, tds_pct: 2, advance_recovery_pct: 10, notes: `From tender ${t.tender_no}`,
  });
  await updateOne('tenders', t.id, { project_id: pid });
  refresh('/tenders', '/projects');
  redirect(`/projects/${pid}`);
}