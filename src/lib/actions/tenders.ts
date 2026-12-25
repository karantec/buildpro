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

  const dq = str(fd, 'qualification') === 'Disqualified'; // disqualified: only the refund applies, everything after is cleared
  // dates
  const dates: Record<string, string> = {};
  for (const k of ['submission_date', 'opening_date', 'emd_date', 'work_order_date', 'start_date', 'expiry_date', 'settlement_date', 'withdrawal_date', 'refund_date']) {
    dates[k] = dq && ['work_order_date', 'start_date', 'expiry_date', 'settlement_date', 'withdrawal_date'].includes(k) ? '' : str(fd, k);
    if (dates[k] && !isDate(dates[k])) return fail('Enter valid dates.');
  }
  if (dates.start_date && dates.expiry_date && dates.expiry_date < dates.start_date) return fail('Expiry date must be on or after the start date.');
  if (dates.work_order_date && dates.start_date && dates.start_date < dates.work_order_date) return fail('Start date cannot be before the work order date.');

  // rate: Above / Below / At Par
  const rateType = str(fd, 'rate_type') || 'At Par';
  if (!(RATE_TYPES as readonly string[]).includes(rateType)) return fail('Select Above, Below or At Par.');
  const ratePct = rateType === 'At Par' ? 0 : num(fd, 'rate_pct');
  if (ratePct < 0 || (rateType === 'Below' && ratePct > 100)) return fail('Enter a valid percentage.');
  const estimated = Math.max(0, num(fd, 'estimated_cost'));

  // money
  const emd = Math.max(0, num(fd, 'emd_amount'));
  const agreement = dq ? 0 : Math.max(0, num(fd, 'agreement_amount'));
  const aps = dq ? 0 : Math.max(0, num(fd, 'additional_performance_security'));
  const settlementAmt = dq ? 0 : Math.max(0, num(fd, 'settlement_amount'));
  const mbBook = dq ? 0 : Math.max(0, num(fd, 'mb_book_amount'));
  const extAmt = dq ? 0 : Math.max(0, num(fd, 'extension_time_amount'));

  // qualification: LOE → no refund at all; Disqualified → refund allowed
  const qualification = str(fd, 'qualification') || 'Pending';
  if (!QUALIFICATIONS.some((q) => q.value === qualification)) return fail('Invalid qualification.');
  let loeValue = 0, refundAmt = 0, refundDate: string | null = null;
  if (qualification === 'LOE') {
    loeValue = Math.max(0, num(fd, 'loe_value'));
    if (!(loeValue > 0)) return fail('Enter the LOE value.');
    if (num(fd, 'refund_amount') > 0 || str(fd, 'emd_status') === 'Refunded') return fail('Refund is not possible once the tender is qualified (LOE).');
  } else if (qualification === 'Disqualified') {
    refundAmt = Math.max(0, num(fd, 'refund_amount'));
    if (refundAmt > emd) return fail('Refund amount cannot be more than the security money (EMD).');
    if (refundAmt > 0 && !dates.refund_date) return fail('Enter the refund date.');
    refundDate = refundAmt > 0 ? dates.refund_date : null;
  }
  const submitted = str(fd, 'emd_status');
  const emdStatus = emd <= 0 ? 'None' : refundAmt > 0 ? 'Refunded' : EMD_KEEP.includes(submitted) ? submitted : 'Paid';

  const duration = dq ? '' : str(fd, 'payment_duration');
  if (duration && !(PAYMENT_DURATIONS as readonly string[]).includes(duration)) return fail('Select a valid payment duration.');

  // memo of payment
  const pct = (k: keyof typeof MEMO_DEFAULTS) => (dq || str(fd, `memo_${k}`) === '' ? MEMO_DEFAULTS[k] : Math.min(100, Math.max(0, num(fd, `memo_${k}`))));
  const memo = {
    sd_pct: pct('sd_pct'), it_pct: pct('it_pct'), cgst_pct: pct('cgst_pct'), sgst_pct: pct('sgst_pct'), cess_pct: pct('cess_pct'),
    s_fee: dq ? 0 : Math.max(0, num(fd, 'memo_s_fee')), royalty: dq ? 0 : Math.max(0, num(fd, 'memo_royalty')),
  };
  const calc = memoOfPayment(mbBook, memo);
  if (mbBook > 0 && calc.byCheque < 0) return fail('Memo deductions are more than the MB Book Amount.');

  const clash = await findOne<{ id: number }>('tenders', { tender_no: tenderNo });
  if (clash && clash.id !== id) return fail('A tender with this number already exists.');

  const p = {
    tender_no: tenderNo, name, department: nul(str(fd, 'department')), location: nul(str(fd, 'location')),
    agency_name: nul(str(fd, 'agency_name')), agency_address: nul(str(fd, 'agency_address')),
    estimated_cost: estimated, rate_type: rateType, rate_pct: ratePct, tender_value: tenderValue(estimated, rateType, ratePct),
    emd_amount: emd, emd_mode: nul(str(fd, 'emd_mode')), emd_ref: nul(str(fd, 'emd_ref')), emd_date: nul(dates.emd_date), emd_status: emdStatus,
    additional_performance_security: aps, agreement_amount: agreement,
    qualification, loe_value: loeValue, refund_amount: refundAmt, refund_date: refundDate, emd_refund_date: refundDate,
    work_order_no: dq ? null : nul(str(fd, 'work_order_no')), work_order_date: nul(dates.work_order_date), start_date: nul(dates.start_date), expiry_date: nul(dates.expiry_date),
    payment_duration: nul(duration),
    settlement_date: nul(dates.settlement_date), settlement_amount: settlementAmt, mb_book_amount: mbBook,
    memo, by_cheque: calc.byCheque, extension_time_amount: extAmt, withdrawal_date: nul(dates.withdrawal_date),
    submission_date: nul(dates.submission_date), opening_date: nul(dates.opening_date), notes: nul(str(fd, 'notes')),
  };
  let tid = id;
  try {
    if (id) await updateOne('tenders', id, p);
    else tid = await insert('tenders', { ...p, our_quote: 0, status: 'Draft', project_id: null, bidders: [] });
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

/** Won tender → new project. Contract value = agreement amount if entered, else the L1 amount. */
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
    contract_value: t.agreement_amount > 0 ? t.agreement_amount : t.awarded_amount ?? t.our_quote ?? 0,
    other_budget: 0, status: 'Planning', gst_rate: 18, retention_pct: 5, tds_pct: 2, advance_recovery_pct: 10, notes: `From tender ${t.tender_no}`,
  });
  await updateOne('tenders', t.id, { project_id: pid });
  refresh('/tenders', '/projects');
  redirect(`/projects/${pid}`);
}