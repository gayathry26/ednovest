import { NextResponse } from 'next/server';
import { getCurrentUser, SessionUser, UserRole } from '@/lib/auth';
import { AppAction, AppModule, hasEffectivePermission } from '@/lib/permissions';

export const API_VERSION = 'v1';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function apiOk<T extends Record<string, unknown>>(data: T, status = 200) {
  return NextResponse.json(
    {
      success: true,
      apiVersion: API_VERSION,
      ...data,
    },
    {
      status,
      headers: { 'X-API-Version': API_VERSION },
    }
  );
}

export function handleApiError(error: unknown, contextLabel = 'API') {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        success: false,
        apiVersion: API_VERSION,
        error: error.message,
        code: error.code,
        ...(error.details ? { details: error.details } : {}),
      },
      {
        status: error.status,
        headers: { 'X-API-Version': API_VERSION },
      }
    );
  }

  const err: any = error;
  if (err?.code === 'P2002') {
    const target = Array.isArray(err?.meta?.target) ? err.meta.target.join(', ') : 'unique field';
    return NextResponse.json(
      {
        success: false,
        apiVersion: API_VERSION,
        code: 'CONFLICT',
        error: `A record with this ${target} already exists.`,
      },
      { status: 409, headers: { 'X-API-Version': API_VERSION } }
    );
  }
  if (err?.code === 'P2003') {
    return NextResponse.json(
      {
        success: false,
        apiVersion: API_VERSION,
        code: 'INVALID_REFERENCE',
        error: 'Referenced parent record does not exist.',
      },
      { status: 400, headers: { 'X-API-Version': API_VERSION } }
    );
  }
  if (err?.code === 'P2025') {
    return NextResponse.json(
      {
        success: false,
        apiVersion: API_VERSION,
        code: 'NOT_FOUND',
        error: 'Requested record was not found.',
      },
      { status: 404, headers: { 'X-API-Version': API_VERSION } }
    );
  }

  console.error(`[${contextLabel}]`, error);
  return NextResponse.json(
    {
      success: false,
      apiVersion: API_VERSION,
      code: 'INTERNAL_ERROR',
      error: err?.message || 'An unexpected server error occurred.',
    },
    { status: 500, headers: { 'X-API-Version': API_VERSION } }
  );
}

export async function requireAuth(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in.');
  }
  return user;
}

export async function requireEffectivePermission(
  user: SessionUser,
  module: AppModule,
  action: AppAction
): Promise<void> {
  const allowed = await hasEffectivePermission(user, module, action);
  if (!allowed) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      `Insufficient permissions: requires ${module}:${action}.`
    );
  }
}

export function getInstitutionScope(user: SessionUser) {
  const schoolId = user.schoolId || 'edvonest-main-school';
  return {
    schoolId,
    branchId: user.branchId || null,
    isSuperAdmin: user.role === 'SUPER_ADMIN',
    /** Reusable Prisma `where` filter enforcing tenant isolation */
    schoolWhere:
      user.role === 'SUPER_ADMIN'
        ? {}
        : { OR: [{ schoolId }, { schoolId: null }] },
    strictSchoolWhere: user.role === 'SUPER_ADMIN' ? {} : { schoolId },
  };
}

export function assertInstitutionAccess(
  user: SessionUser,
  targetSchoolId: string | null | undefined
) {
  if (user.role === 'SUPER_ADMIN') return;
  const userSchool = user.schoolId || 'edvonest-main-school';
  if (targetSchoolId && targetSchoolId !== userSchool) {
    throw new ApiError(
      403,
      'TENANT_ISOLATION_VIOLATION',
      'Cross-institution access denied.'
    );
  }
}

// -------------------------------------------------------------
// Central Input Validation Helpers
// -------------------------------------------------------------

export const VALID_ROLES: UserRole[] = [
  'SUPER_ADMIN',
  'SCHOOL_ADMIN',
  'PRINCIPAL',
  'VICE_PRINCIPAL',
  'TEACHER',
  'CLASS_TEACHER',
  'ACCOUNTANT',
  'HR_MANAGER',
  'LIBRARIAN',
  'TRANSPORT_MANAGER',
  'TRANSPORT_STAFF',
  'COUNSELLOR',
  'NURSE',
  'STUDENT',
  'PARENT',
  'RECEPTIONIST',
];

export function validateRequiredString(val: unknown, fieldName: string, minLen = 1, maxLen = 200): string {
  const s = String(val ?? '').trim();
  if (s.length < minLen) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${fieldName} is required (min ${minLen} characters).`);
  }
  if (s.length > maxLen) {
    throw new ApiError(400, 'VALIDATION_ERROR', `${fieldName} exceeds max length of ${maxLen}.`);
  }
  return s;
}

export function validateEmail(val: unknown): string {
  const s = validateRequiredString(val, 'Email', 5, 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Please provide a valid email address.');
  }
  return s;
}

export function validatePasswordStrength(password: unknown): string {
  const s = String(password ?? '');
  if (s.length < 8) {
    throw new ApiError(400, 'WEAK_PASSWORD', 'Password must be at least 8 characters long.');
  }
  if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) {
    throw new ApiError(
      400,
      'WEAK_PASSWORD',
      'Password must include at least one letter and one number.'
    );
  }
  return s;
}

export function validateRole(val: unknown): UserRole {
  const r = String(val ?? '').trim().toUpperCase() as UserRole;
  if (!VALID_ROLES.includes(r)) {
    throw new ApiError(400, 'VALIDATION_ERROR', `Invalid role: ${val}`);
  }
  return r;
}

export function validateDateRange(startVal: unknown, endVal: unknown): { startDate: Date; endDate: Date } {
  const startDate = new Date(String(startVal ?? ''));
  const endDate = new Date(String(endVal ?? ''));
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime())) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Valid startDate and endDate are required.');
  }
  if (endDate <= startDate) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'endDate must be strictly after startDate.');
  }
  return { startDate, endDate };
}
