import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const sessionToken = request.cookies.get('edvonest_session')?.value;

  // Optimistic auth guard for /dashboard/*
  if (pathname.startsWith('/dashboard')) {
    if (!sessionToken) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  // Optimistic auth guard & API version header for /api/v1/* (except /api/v1/health)
  if (pathname.startsWith('/api/v1') && !pathname.startsWith('/api/v1/health')) {
    if (!sessionToken) {
      return NextResponse.json(
        {
          success: false,
          apiVersion: 'v1',
          code: 'UNAUTHORIZED',
          error: 'Authentication required. Please sign in.',
        },
        { status: 401, headers: { 'X-API-Version': 'v1' } }
      );
    }
  }

  const res = NextResponse.next();
  if (pathname.startsWith('/api/v1')) {
    res.headers.set('X-API-Version', 'v1');
  }
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('X-Frame-Options', 'SAMEORIGIN');
  return res;
}

export const config = {
  matcher: ['/dashboard/:path*', '/api/v1/:path*'],
};
