import { revalidatePath } from 'next/cache';
import { isDuplicate } from '../db';

export type ActionState = { error?: string; ok?: string } | null;

export const fail = (error: string): ActionState => ({ error });
export const ok = (msg = 'Saved'): ActionState => ({ ok: msg });

export const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
export const num = (fd: FormData, k: string) => {
  const raw = String(fd.get(k) ?? '').replace(/,/g, '').trim();
  const v = Number(raw);
  return raw !== '' && Number.isFinite(v) ? v : 0;
};
export const optId = (fd: FormData, k: string): number | null => {
  const v = str(fd, k);
  const n = Number(v);
  return v && Number.isFinite(n) && n > 0 ? n : null;
};
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const isDateTime = (s: string) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
export const nul = (s: string) => (s === '' ? null : s);

export const NO_WRITE = 'Your account is read-only. Ask an administrator for write access.';

export function refresh(...paths: string[]) {
  revalidatePath('/', 'layout');
  for (const p of paths) revalidatePath(p);
}

/** Returns `msg` when the error is a duplicate-key error, else null. */
export function uniqueError(e: unknown, msg: string): string | null {
  return isDuplicate(e) ? msg : null;
}
