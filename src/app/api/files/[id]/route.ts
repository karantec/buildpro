import { NextResponse, type NextRequest } from 'next/server';
import { getSession } from '@/lib/auth';
import { loadFile } from '@/lib/files';

export const dynamic = 'force-dynamic';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new NextResponse('Unauthorized', { status: 401 });
  const { id } = await params;
  const f = await loadFile(Number(id));
  if (!f) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(f.bytes), {
    headers: {
      'Content-Type': f.doc.mime,
      'Content-Disposition': `inline; filename="${f.doc.original_name}"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': 'private, max-age=0, must-revalidate',
    },
  });
}
