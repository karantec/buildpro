import { NextResponse } from 'next/server';
import { ping } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ping();
    return NextResponse.json({ status: 'ok' });
  } catch {
    return NextResponse.json({ status: 'error' }, { status: 500 });
  }
}
