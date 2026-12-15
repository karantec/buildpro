import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const PUBLIC = ['/login', '/setup', '/api/health'];

function key() {
  const s = process.env.AUTH_SECRET || (process.env.NODE_ENV !== 'production' ? 'dev-only-secret-change-me-32-chars-min!!' : '');
  return s ? new TextEncoder().encode(s) : null;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next();

  const token = req.cookies.get('bp_session')?.value;
  const k = key();
  if (token && k) {
    try {
      await jwtVerify(token, k);
      return NextResponse.next();
    } catch {
      /* fall through to redirect */
    }
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  const res = NextResponse.redirect(url);
  if (token) res.cookies.delete('bp_session');
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)'],
};
