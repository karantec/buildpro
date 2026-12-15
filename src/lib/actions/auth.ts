'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { count, findOne, insert, saveCompanyDoc, getCompanyDoc } from '../db';
import {
  clearFailures, createSession, destroySession, hashPassword, noteFailure, throttled, verifyPassword,
} from '../auth';
import { checkTaxIds } from '../utils';
import { fail, str, type ActionState } from './common';

export async function login(_p: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const key = `${ip}|${email}`;
  if (throttled(key)) return fail('Too many failed attempts. Please wait 15 minutes and try again.');

  const u = await findOne<{ id: number; password_hash: string; active: number }>('users', { email });
  const valid = u && u.active && (await verifyPassword(password, u.password_hash));
  if (!valid) {
    noteFailure(key);
    return fail('Invalid email or password.');
  }
  clearFailures(key);
  await createSession(u.id);
  redirect('/');
}

export async function logout() {
  await destroySession();
  redirect('/login');
}

const SEED_MATERIALS: [string, string, string, string, number, number, number][] = [
  // name, category, unit, hsn, gst, min stock, rate (ex-GST)
  ['Cement (OPC 53)', 'Cement', 'Bag', '2523', 18, 200, 385],
  ['Steel TMT Bars (Fe500)', 'Steel', 'Kg', '7214', 18, 2000, 62],
  ['River Sand', 'Aggregates', 'Cft', '2505', 5, 500, 38],
  ['Fly Ash Bricks', 'Bricks', 'Nos', '6815', 5, 5000, 7],
  ['Stone Aggregate 20mm', 'Aggregates', 'Cft', '2517', 5, 500, 42],
  ['Stone Aggregate 10mm', 'Aggregates', 'Cft', '2517', 5, 300, 45],
];

export async function setup(_p: ActionState, fd: FormData): Promise<ActionState> {
  if ((await count('users')) > 0) return fail('Setup is already complete. Please sign in.');
  const company = str(fd, 'company');
  const gstin = str(fd, 'gstin').toUpperCase();
  const pan = str(fd, 'pan').toUpperCase();
  const state = str(fd, 'state_code') || gstin.slice(0, 2) || '20';
  const name = str(fd, 'name');
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  if (!company || !name || !email) return fail('Company name, your name and email are required.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail('Enter a valid email address.');
  if (password.length < 8) return fail('Password must be at least 8 characters.');
  const taxErr = checkTaxIds(gstin, pan);
  if (taxErr) return fail(taxErr);

  const hash = await hashPassword(password);
  await getCompanyDoc();
  await saveCompanyDoc({ name: company, gstin: gstin || null, pan: pan || null, state_code: state });
  const uid = await insert('users', { name, email, password_hash: hash, role: 'admin', active: 1 });
  if (fd.get('seed_materials') === 'on') {
    for (const [n, category, unit, hsn, gst, min, rate] of SEED_MATERIALS)
      if (!(await findOne('materials', { name: n }))) await insert('materials', { name: n, category, unit, hsn, gst_rate: gst, min_stock: min, rate });
  }
  await createSession(uid);
  redirect('/');
}
