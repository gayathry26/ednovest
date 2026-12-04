import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PRINCIPAL_WRITE_ALLOWLIST = [
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/password',
  '/api/search',
  '/api/v1/search',
  '/api/v1/report-cards', // allow only RECORD_DOWNLOAD checked in route; wait — block mutating calls in route AND check here!
];

function decodeJwtRoleEdge(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const jsonStr = atob(padded);
    const payload = JSON.parse(jsonStr);
    return typeof payload?.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const method = request.method.toUpperCase();
  const sessionToken = request.cookies.get('edvonest_session')?.value;

  // Optimistic auth & strict 4-role route guard for /dashboard/*
  if (pathname.startsWith('/dashboard')) {
    if (!sessionToken) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }

    const role = decodeJwtRoleEdge(sessionToken);
    if (role && pathname !== '/dashboard' && pathname !== '/dashboard/unauthorized') {
      const matchesPrefix = (prefixes: string[]) =>
        prefixes.some((p) => pathname === p || pathname.startsWith(p + '/'));

      if (role === 'ACCOUNTANT') {
        const ACCOUNTANT_ALLOWED = ['/dashboard/student-accounts', '/dashboard/fees', '/dashboard/fees-v2'];
        if (!matchesPrefix(ACCOUNTANT_ALLOWED)) {
          return NextResponse.redirect(new URL('/dashboard/unauthorized', request.url));
        }
      } else if (role === 'PRINCIPAL') {
        const PRINCIPAL_FORBIDDEN = [
          '/dashboard/settings',
          '/dashboard/roles',
          '/dashboard/security',
          '/dashboard/imports',
          '/dashboard/approvals',
        ];
        if (matchesPrefix(PRINCIPAL_FORBIDDEN)) {
          return NextResponse.redirect(new URL('/dashboard/unauthorized', request.url));
        }
      } else if (role === 'PARENT') {
        const PARENT_ALLOWED = ['/dashboard/parent'];
        if (!matchesPrefix(PARENT_ALLOWED)) {
          return NextResponse.redirect(new URL('/dashboard/unauthorized', request.url));
        }
      } else if (role === 'TEACHER' || role === 'CLASS_TEACHER') {
        const FACULTY_FORBIDDEN = [
          '/dashboard/fees',
          '/dashboard/fees-v2',
          '/dashboard/inventory',
          '/dashboard/hr',
          '/dashboard/settings',
          '/dashboard/roles',
          '/dashboard/security',
          '/dashboard/imports',
          '/dashboard/approvals',
          '/dashboard/admissions',
          '/dashboard/transport',
          '/dashboard/hostel',
        ];
        if (matchesPrefix(FACULTY_FORBIDDEN)) {
          return NextResponse.redirect(new URL('/dashboard/unauthorized', request.url));
        }
      }
    }
  }

  // Global defense-in-depth: PARENT can ONLY call dedicated /api/parent/*, /api/auth/*, /api/v1/rbac/me, and report card PDF download
  if (pathname.startsWith('/api/') && sessionToken) {
    const role = decodeJwtRoleEdge(sessionToken);
    if (role === 'PARENT') {
      const PARENT_API_ALLOWLIST = [
        '/api/auth/',
        '/api/v1/rbac/me',
        '/api/parent/',
      ];
      const allowed = PARENT_API_ALLOWLIST.some((p) => pathname === p || pathname.startsWith(p));
      if (!allowed) {
        return NextResponse.json(
          {
            success: false,
            code: 'PARENT_PORTAL_ONLY',
            error: 'Forbidden: Parent accounts can only access dedicated Parent Portal APIs.',
          },
          { status: 403 }
        );
      }
    }
  }

  // Global defense-in-depth: PRINCIPAL is STRICTLY VIEW-ONLY across all write API endpoints
  if (
    pathname.startsWith('/api/') &&
    WRITE_METHODS.has(method) &&
    sessionToken &&
    !['/api/auth/login', '/api/auth/logout', '/api/auth/password', '/api/search', '/api/v1/search'].some(
      (p) => pathname === p || pathname.startsWith(p + '/')
    )
  ) {
    const role = decodeJwtRoleEdge(sessionToken);
    if (role === 'PRINCIPAL') {
      return NextResponse.json(
        {
          success: false,
          code: 'PRINCIPAL_READ_ONLY',
          error: 'Forbidden: Principal role has view-only access and cannot create, modify, or delete records.',
        },
        { status: 403 }
      );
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
  matcher: ['/dashboard/:path*', '/api/:path*'],
};
