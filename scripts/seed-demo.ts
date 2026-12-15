/* Loads sample data into an EMPTY database so you can explore the app.
 * Usage: npm run seed:demo      (login: demo@buildpro.local / demo12345)
 * Refuses to run if the database already has users. */
import fs from 'node:fs';
import bcrypt from 'bcryptjs';

// Load .env (tsx does not) before the DB module reads MONGODB_URI.
try {
  for (const line of fs.readFileSync('.env', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
} catch {}


const d = (offset: number) => new Date(Date.now() - offset * 86400000).toISOString().slice(0, 10);
const r2 = (n: number) => Math.round(n * 100) / 100;

async function main() {
  const { count, insert, saveCompanyDoc, getCompanyDoc } = await import('../src/lib/db');
  if ((await count('users')) > 0) {
    console.error('Database already has data. Demo seed only runs on an empty database.');
    process.exit(1);
  }
  await getCompanyDoc();
  await saveCompanyDoc({
    name: 'Sharma Constructions Pvt Ltd', gstin: '20ABCDE1234F1Z5', pan: 'ABCDE1234F', state_code: '20',
    address: 'Main Road, Bistupur, Jamshedpur, Jharkhand 831001', phone: '0657-2345678', email: 'accounts@sharmaconstructions.in',
    bank_name: 'State Bank of India', bank_account: '30123456789', bank_ifsc: 'SBIN0001234', invoice_prefix: 'SCP',
    terms: '1. Payment within 30 days of invoice.\n2. Interest @ 18% p.a. on overdue amounts.\n3. Subject to Jamshedpur jurisdiction.',
  });
  await insert('users', { name: 'Demo Admin', email: 'demo@buildpro.local', password_hash: bcrypt.hashSync('demo12345', 10), role: 'admin', active: 1 });

  const mats: Record<string, number> = {};
  for (const [n, c, u, h, g, m, rate] of [
    ['Cement (OPC 53)', 'Cement', 'Bag', '2523', 18, 200, 385], ['Steel TMT Bars (Fe500)', 'Steel', 'Kg', '7214', 18, 2000, 62],
    ['River Sand', 'Aggregates', 'Cft', '2505', 5, 500, 38], ['Fly Ash Bricks', 'Bricks', 'Nos', '6815', 5, 5000, 7],
  ] as const) mats[n] = await insert('materials', { name: n, category: c, unit: u, hsn: h, gst_rate: g, min_stock: m, rate });

  const c1 = await insert('clients', { name: 'Jharkhand Housing Board', gstin: '20AAAJH1111A1Z2', state_code: '20', address: 'Ranchi, Jharkhand', contact_person: 'R. Kumar', phone: '9800000001' });
  const c2 = await insert('clients', { name: 'Eastern Retail Pvt Ltd', gstin: '19AAACE2222B1Z9', state_code: '19', address: 'Kolkata, West Bengal', contact_person: 'S. Das', phone: '9800000002' });

  const v1 = await insert('vendors', { name: 'Om Traders (Tata Steel dealer)', category: 'Material Supplier', gstin: '20AAAFO3333C1Z4', state_code: '20', tds_pct: 0, address: 'Adityapur, Jamshedpur' });
  const v2 = await insert('vendors', { name: 'UltraTech Cement Depot', category: 'Material Supplier', gstin: '20AAACU4444D1Z6', state_code: '20', tds_pct: 0, address: 'Sakchi, Jamshedpur' });
  await insert('vendors', { name: 'Raju Labour Subcontractor', category: 'Subcontractor', state_code: '20', tds_pct: 1 });
  const v4 = await insert('vendors', { name: 'Balaji JCB Hire', category: 'Equipment Hire', state_code: '20', tds_pct: 1 });

  const proj = { gst_rate: 18, retention_pct: 5, tds_pct: 2, advance_recovery_pct: 10, status: 'Active', end_date: null, notes: null };
  const p1 = await insert('projects', { ...proj, code: 'PRJ-001', name: 'Housing Block A – Ranchi', client_id: c1, location: 'Ranchi', state_code: '20', start_date: d(90), contract_value: 2500000, other_budget: 150000 });
  const p2 = await insert('projects', { ...proj, code: 'PRJ-002', name: 'Retail Showroom – Kolkata', client_id: c2, location: 'Kolkata', state_code: '19', start_date: d(40), contract_value: 1200000, other_budget: 80000 });

  const boq: [number, string, string, string, number, number, number][] = [
    [p1, '1.1', 'Excavation in foundation', 'Cum', 120, 0, 180], [p1, '1.2', 'PCC 1:4:8 in foundation', 'Cum', 30, 4200, 650],
    [p1, '2.1', 'RCC M25 in columns & beams', 'Cum', 85, 7800, 1400], [p1, '3.1', 'Brick masonry in CM 1:6', 'Cum', 140, 4600, 900],
    [p2, '1.1', 'Earthwork excavation', 'Cum', 80, 0, 180], [p2, '2.1', 'RCC M25 slab', 'Cum', 60, 7800, 1400],
  ];
  const boqIds: Record<string, number> = {};
  let sort = 0;
  for (const b of boq) boqIds[`${b[0]}:${b[1]}`] = await insert('boq_items', { project_id: b[0], item_no: b[1], description: b[2], hsn_sac: '9954', unit: b[3], quantity: b[4], unit_rate: b[5], labour_rate: b[6], client_rate: 0, sort: ++sort });

  // Vendor bills with stock receipts into the central store
  const bill = async (vendor: number, no: string, date: string, lines: [string, number, number, number][]) => {
    let taxable = 0, tax = 0;
    const L = lines.map(([m, q, r, g]) => { const t = q * r; taxable += t; tax += (t * g) / 100; return { description: m, hsn_sac: null, material_id: mats[m], project_id: null, cost_head: 'Material', qty: q, unit: null, rate: r, gst_rate: g, taxable: t }; });
    const half = r2(tax / 2);
    const bid = await insert('vendor_bills', { vendor_id: vendor, bill_no: no, bill_date: date, due_date: d(-0), itc_eligible: 1, taxable, cgst: half, sgst: r2(tax - half), igst: 0, total: r2(taxable + tax), tds_pct: 0, tds_amount: 0, net_payable: r2(taxable + tax), notes: null, lines: L });
    for (const l of L) await insert('stock_moves', { material_id: l.material_id, project_id: null, move_date: date, type: 'RECEIPT', qty: l.qty, rate: l.rate, gst_rate: l.gst_rate, total_amount: r2(l.taxable * (1 + l.gst_rate / 100)), ref_type: 'bill', ref_id: bid, transfer_id: null, vendor_name: null, note: null });
    return bid;
  };
  await bill(v1, 'OM/101', d(60), [['Steel TMT Bars (Fe500)', 8000, 62, 18]]);
  const b2 = await bill(v2, 'UT/552', d(55), [['Cement (OPC 53)', 600, 385, 18]]);
  await bill(v2, 'UT/601', d(20), [['Cement (OPC 53)', 300, 392, 18], ['River Sand', 1500, 38, 5]]);
  await insert('vendor_payments', { vendor_id: v2, bill_id: b2, pay_date: d(40), amount: 100000, mode: 'Bank', ref: null, note: null });

  const issue = async (m: string, p: number, q: number, date: string) => {
    const rate = m.startsWith('Cement') ? 385 : m.startsWith('Steel') ? 62 : 38;
    const tid = `${m}${date}${p}`;
    const base = { material_id: mats[m], move_date: date, rate, gst_rate: 0, total_amount: null, ref_type: null, ref_id: null, vendor_name: null, note: null, transfer_id: tid };
    await insert('stock_moves', { ...base, project_id: null, type: 'ISSUE_OUT', qty: -q });
    await insert('stock_moves', { ...base, project_id: p, type: 'ISSUE_IN', qty: q });
  };
  await issue('Cement (OPC 53)', p1, 400, d(50)); await issue('Steel TMT Bars (Fe500)', p1, 5000, d(48));
  await issue('River Sand', p1, 800, d(30)); await issue('Cement (OPC 53)', p2, 150, d(25));

  // Labour
  const workers: { id: number; wage: number }[] = [];
  for (const [n, t, wage, ot] of [['Ramesh Singh', 'Mason', 800, 100], ['Sunil Oraon', 'Helper', 500, 65], ['Mohan Lal', 'Carpenter', 750, 95], ['Geeta Devi', 'Helper', 480, 60]] as const)
    workers.push({ id: await insert('workers', { name: n, trade: t, daily_wage: wage, half_day_wage: r2(wage / 2), ot_rate: ot, phone: null, active: 1, joined_on: null }), wage });
  for (let day = 14; day >= 1; day--) {
    const date = d(day);
    if (new Date(date + 'T00:00:00Z').getUTCDay() === 0) continue;
    for (const [i, w] of workers.entries()) {
      const status = (day + i) % 9 === 0 ? 'A' : (day + i) % 7 === 0 ? 'H' : 'P';
      const wage = status === 'P' ? w.wage : status === 'H' ? r2(w.wage / 2) : 0;
      await insert('attendance', { worker_id: w.id, project_id: i < 2 ? p1 : p2, att_date: date, status, ot_hours: 0, wage });
    }
  }
  await insert('labour_advances', { worker_id: workers[1].id, project_id: p1, adv_date: d(10), amount: 1000, note: 'Festival advance' });

  // Client billing: advance + RA bill 1
  await insert('client_receipts', { project_id: p1, client_id: c1, invoice_id: null, rcpt_date: d(80), amount: 250000, kind: 'ADVANCE', mode: 'Bank', ref: 'UTR889900', note: null });
  const items: [string, string, number, number][] = [['1.1', 'Excavation in foundation', 120, 180], ['1.2', 'PCC 1:4:8 in foundation', 30, 4850], ['2.1', 'RCC M25 in columns & beams', 40, 9200]];
  const gross = items.reduce((s, l) => s + l[2] * l[3], 0);
  const tax = r2(gross * 0.18), total = Math.round(gross + tax), ret = r2(gross * 0.05), tds = r2(gross * 0.02), adv = Math.min(250000, r2(gross * 0.1));
  const iid = await insert('invoices', {
    project_id: p1, client_id: c1, inv_no: 'SCP/2026-27/001', inv_date: d(30), due_date: d(0), inv_type: 'RA', ra_no: 1, period_from: null, period_to: null,
    gross_amount: gross, gst_rate: 18, cgst: r2(tax / 2), sgst: r2(tax / 2), igst: 0, gst_total: tax, round_off: r2(total - (gross + tax)), invoice_total: total,
    retention_pct: 5, retention_amount: ret, advance_recovery: adv, tds_pct: 2, tds_amount: tds, other_deduction: 0, other_deduction_note: null,
    net_payable: r2(total - ret - adv - tds), notes: null,
    lines: items.map(([no, desc, q, r]) => ({ boq_item_id: boqIds[`${p1}:${no}`], item_no: no, description: desc, hsn_sac: '9954', unit: 'Cum', prev_qty: 0, this_qty: q, rate: r, amount: q * r })),
  });
  await insert('client_receipts', { project_id: p1, client_id: c1, invoice_id: iid, rcpt_date: d(12), amount: 300000, kind: 'RECEIPT', mode: 'Bank', ref: null, note: null });

  await insert('expenses', { project_id: p1, exp_date: d(15), category: 'Transport', description: 'Hywa hire for material', vendor_id: null, amount: 15000, gst_rate: 0, cgst: 0, sgst: 0, igst: 0, total: 15000, itc_eligible: 0, paid_mode: 'Cash', ref: null });
  await insert('expenses', { project_id: p2, exp_date: d(10), category: 'Equipment Rent', description: 'Shuttering rental', vendor_id: null, amount: 20000, gst_rate: 18, cgst: 1800, sgst: 1800, igst: 0, total: 23600, itc_eligible: 1, paid_mode: 'Bank', ref: null });

  // Equipment (JCB) log: 2 finished sessions
  const ts = (dayOff: number, h: number) => `${d(dayOff)}T${String(h).padStart(2, '0')}:00`;
  await insert('equipment_logs', { project_id: p1, equipment: 'JCB', reg_no: 'JH05 AB 1234', vendor_id: v4, operator: 'Pappu', start_at: ts(9, 8), end_at: ts(9, 17), rate_basis: 'HOUR', rate: 1100, idle_hours: 1, qty: 8, amount: 8800, gst_rate: 18, gst_amount: 1584, total: 10384, itc_eligible: 1, notes: 'Foundation digging' });
  await insert('equipment_logs', { project_id: p1, equipment: 'JCB', reg_no: 'JH05 AB 1234', vendor_id: v4, operator: 'Pappu', start_at: ts(8, 8), end_at: ts(8, 13), rate_basis: 'HOUR', rate: 1100, idle_hours: 0, qty: 5, amount: 5500, gst_rate: 18, gst_amount: 990, total: 6490, itc_eligible: 1, notes: null });
  console.log('Demo data loaded. Sign in with demo@buildpro.local / demo12345');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
