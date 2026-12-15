'use server';

import { redirect } from 'next/navigation';
import { byId, find, findOne, insert, remove, updateOne } from '../db';
import { writer } from '../auth';
import { rankBidders } from '../utils';
import { fail, isDate, NO_WRITE, nul, num, ok, optId, refresh, str, uniqueError, type ActionState } from './common';

const STATUSES = ['Draft', 'Submitted', 'Opened', 'Won', 'Lost', 'Cancelled'];
const EMD_STATUS = ['None', 'Paid', 'Refunded', 'Adjusted', 'Forfeited'];

export async function saveTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const id = optId(fd, 'id');
  const tenderNo = str(fd, 'tender_no');
  const name = str(fd, 'name');
  if (!tenderNo || !name) return fail('Tender number and name are required.');
  const sub = str(fd, 'submission_date');
  const open = str(fd, 'opening_date');
  const emdDate = str(fd, 'emd_date');
  for (const d of [sub, open, emdDate]) if (d && !isDate(d)) return fail('Enter valid dates.');
  const emd = Math.max(0, num(fd, 'emd_amount'));
  const emdStatus = emd > 0 ? (EMD_STATUS.includes(str(fd, 'emd_status')) && str(fd, 'emd_status') !== 'None' ? str(fd, 'emd_status') : 'Paid') : 'None';
  const clash = await findOne<{ id: number }>('tenders', { tender_no: tenderNo });
  if (clash && clash.id !== id) return fail('A tender with this number already exists.');
  const p = {
    tender_no: tenderNo, name, department: nul(str(fd, 'department')), location: nul(str(fd, 'location')), estimated_cost: Math.max(0, num(fd, 'estimated_cost')),
    emd_amount: emd, emd_mode: nul(str(fd, 'emd_mode')), emd_ref: nul(str(fd, 'emd_ref')), emd_date: nul(emdDate), emd_status: emdStatus,
    emd_refund_date: nul(str(fd, 'emd_refund_date')), submission_date: nul(sub), opening_date: nul(open), notes: nul(str(fd, 'notes')),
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

/** Won tender → new project with the L1 amount as contract value. */
export async function convertTender(_p: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await writer())) return fail(NO_WRITE);
  const t = await byId<any>('tenders', optId(fd, 'id'));
  if (!t) return fail('Tender not found.');
  if (t.status !== 'Won') return fail('Only a Won tender can be converted to a project.');
  if (t.project_id) redirect(`/projects/${t.project_id}`);
  let clientId: number | null = null;
  if (t.department) {
    const hit = (await find<any>('clients')).find((c) => c.name.toLowerCase() === t.department.toLowerCase());
    clientId = hit ? hit.id : await insert('clients', { name: t.department });
  }
  const code = `PRJ-${String(Math.max(0, ...(await find<any>('projects')).map((p) => p.id)) + 1).padStart(3, '0')}`;
  const pid = await insert('projects', {
    code, name: t.name, client_id: clientId, location: t.location, state_code: null, start_date: null, end_date: null, contract_value: t.awarded_amount ?? t.our_quote ?? 0,
    other_budget: 0, status: 'Planning', gst_rate: 18, retention_pct: 5, tds_pct: 2, advance_recovery_pct: 10, notes: `From tender ${t.tender_no}`,
  });
  await updateOne('tenders', t.id, { project_id: pid });
  refresh('/tenders', '/projects');
  redirect(`/projects/${pid}`);
}
