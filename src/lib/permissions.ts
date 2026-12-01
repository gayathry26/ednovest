import { UserRole, SessionUser } from './auth';
import { prisma } from './db';

export type AppModule =
  | 'DASHBOARD'
  | 'STUDENTS'
  | 'ACADEMICS'
  | 'ACADEMIC_INTELLIGENCE'
  | 'AI_LEARNING'
  | 'QUESTION_BANK'
  | 'LESSON_PLANS'
  | 'CAMPUS_SAFETY'
  | 'HEALTH_CLINIC'
  | 'ADMISSIONS'
  | 'STUDENT_PORTFOLIO'
  | 'PARENT_PORTAL'
  | 'INVENTORY'
  | 'HR_MANAGEMENT'
  | 'COMMAND_CENTRE'
  | 'CERTIFICATES'
  | 'EVENTS'
  | 'MULTI_CAMPUS'
  | 'ATTENDANCE'
  | 'EXAMINATIONS'
  | 'FEES_FINANCE'
  | 'COMMUNICATION'
  | 'TRANSPORT'
  | 'LIBRARY'
  | 'REPORTS'
  | 'SETTINGS'
  | 'AUDIT_LOGS'
  | 'LIFECYCLE'
  | 'PTM_MANAGEMENT'
  | 'HOSTEL'
  | 'PLATFORM_ADMIN'
  // Phase A: Platform Foundation Modules
  | 'NOTIFICATIONS_ENGINE'
  | 'APPROVALS'
  | 'IMPORT_WIZARD'
  | 'DOCUMENT_TEMPLATES'
  | 'SECURITY_PRIVACY';

export type AppAction = 'VIEW' | 'CREATE' | 'EDIT' | 'DELETE' | 'APPROVE';

export const ROLE_MODULE_PERMISSIONS: Record<UserRole, AppModule[]> = {
  SUPER_ADMIN: [
    'DASHBOARD', 'STUDENTS', 'ACADEMICS', 'ACADEMIC_INTELLIGENCE', 'AI_LEARNING',
    'QUESTION_BANK', 'LESSON_PLANS', 'CAMPUS_SAFETY', 'HEALTH_CLINIC', 'ADMISSIONS',
    'STUDENT_PORTFOLIO', 'PARENT_PORTAL', 'INVENTORY', 'HR_MANAGEMENT', 'COMMAND_CENTRE',
    'CERTIFICATES', 'EVENTS', 'MULTI_CAMPUS', 'ATTENDANCE', 'EXAMINATIONS',
    'FEES_FINANCE', 'COMMUNICATION', 'TRANSPORT', 'LIBRARY', 'REPORTS', 'SETTINGS', 'AUDIT_LOGS', 'LIFECYCLE',
    'PTM_MANAGEMENT', 'HOSTEL', 'PLATFORM_ADMIN',
    'NOTIFICATIONS_ENGINE', 'APPROVALS', 'IMPORT_WIZARD', 'DOCUMENT_TEMPLATES', 'SECURITY_PRIVACY',
  ],
  SCHOOL_ADMIN: [
    'DASHBOARD', 'STUDENTS', 'ACADEMICS', 'ACADEMIC_INTELLIGENCE', 'AI_LEARNING',
    'QUESTION_BANK', 'LESSON_PLANS', 'CAMPUS_SAFETY', 'HEALTH_CLINIC', 'ADMISSIONS',
    'STUDENT_PORTFOLIO', 'PARENT_PORTAL', 'INVENTORY', 'HR_MANAGEMENT', 'COMMAND_CENTRE',
    'CERTIFICATES', 'EVENTS', 'MULTI_CAMPUS', 'ATTENDANCE', 'EXAMINATIONS',
    'FEES_FINANCE', 'COMMUNICATION', 'TRANSPORT', 'LIBRARY', 'REPORTS', 'SETTINGS', 'AUDIT_LOGS', 'LIFECYCLE',
    'PTM_MANAGEMENT', 'HOSTEL',
    'NOTIFICATIONS_ENGINE', 'APPROVALS', 'IMPORT_WIZARD', 'DOCUMENT_TEMPLATES', 'SECURITY_PRIVACY',
  ],
  PRINCIPAL: [
    'DASHBOARD', 'STUDENTS', 'ACADEMICS', 'ACADEMIC_INTELLIGENCE', 'AI_LEARNING',
    'QUESTION_BANK', 'LESSON_PLANS', 'CAMPUS_SAFETY', 'HEALTH_CLINIC', 'ADMISSIONS',
    'STUDENT_PORTFOLIO', 'PARENT_PORTAL', 'COMMAND_CENTRE', 'CERTIFICATES', 'EVENTS', 'ATTENDANCE',
    'EXAMINATIONS', 'FEES_FINANCE', 'COMMUNICATION', 'TRANSPORT', 'LIBRARY', 'REPORTS', 'AUDIT_LOGS', 'LIFECYCLE',
    'PTM_MANAGEMENT', 'HOSTEL',
    'NOTIFICATIONS_ENGINE', 'APPROVALS', 'IMPORT_WIZARD', 'DOCUMENT_TEMPLATES', 'SECURITY_PRIVACY',
  ],
  VICE_PRINCIPAL: [
    'DASHBOARD', 'STUDENTS', 'ACADEMICS', 'ACADEMIC_INTELLIGENCE', 'AI_LEARNING',
    'QUESTION_BANK', 'LESSON_PLANS', 'CAMPUS_SAFETY', 'ADMISSIONS', 'STUDENT_PORTFOLIO',
    'COMMAND_CENTRE', 'EVENTS', 'ATTENDANCE', 'EXAMINATIONS', 'COMMUNICATION', 'REPORTS', 'LIFECYCLE',
    'PTM_MANAGEMENT', 'NOTIFICATIONS_ENGINE', 'APPROVALS', 'DOCUMENT_TEMPLATES',
  ],
  TEACHER: [
    'DASHBOARD', 'STUDENTS', 'ACADEMICS', 'ACADEMIC_INTELLIGENCE', 'AI_LEARNING',
    'QUESTION_BANK', 'LESSON_PLANS', 'STUDENT_PORTFOLIO', 'ATTENDANCE', 'EXAMINATIONS',
    'COMMUNICATION', 'LIBRARY', 'EVENTS', 'LIFECYCLE', 'PTM_MANAGEMENT', 'APPROVALS',
  ],
  CLASS_TEACHER: [
    'DASHBOARD', 'STUDENTS', 'ACADEMICS', 'ACADEMIC_INTELLIGENCE', 'AI_LEARNING',
    'QUESTION_BANK', 'LESSON_PLANS', 'CAMPUS_SAFETY', 'STUDENT_PORTFOLIO', 'ATTENDANCE',
    'EXAMINATIONS', 'COMMUNICATION', 'LIBRARY', 'EVENTS', 'LIFECYCLE', 'PTM_MANAGEMENT', 'APPROVALS',
  ],
  ACCOUNTANT: [
    'DASHBOARD', 'STUDENTS', 'FEES_FINANCE', 'INVENTORY', 'REPORTS', 'COMMUNICATION',
    'APPROVALS', 'IMPORT_WIZARD', 'DOCUMENT_TEMPLATES',
  ],
  HR_MANAGER: [
    'DASHBOARD', 'HR_MANAGEMENT', 'ATTENDANCE', 'REPORTS', 'COMMUNICATION',
    'APPROVALS', 'IMPORT_WIZARD', 'DOCUMENT_TEMPLATES',
  ],
  LIBRARIAN: [
    'DASHBOARD', 'LIBRARY', 'INVENTORY', 'COMMUNICATION', 'IMPORT_WIZARD', 'APPROVALS',
  ],
  TRANSPORT_MANAGER: [
    'DASHBOARD', 'TRANSPORT', 'CAMPUS_SAFETY', 'INVENTORY', 'COMMUNICATION', 'REPORTS', 'IMPORT_WIZARD', 'APPROVALS',
  ],
  TRANSPORT_STAFF: [
    'DASHBOARD', 'TRANSPORT', 'CAMPUS_SAFETY',
  ],
  COUNSELLOR: [
    'DASHBOARD', 'STUDENTS', 'HEALTH_CLINIC', 'ACADEMIC_INTELLIGENCE', 'STUDENT_PORTFOLIO', 'COMMUNICATION', 'PTM_MANAGEMENT', 'APPROVALS',
  ],
  NURSE: [
    'DASHBOARD', 'HEALTH_CLINIC', 'CAMPUS_SAFETY', 'STUDENTS', 'COMMUNICATION',
  ],
  STUDENT: [
    'DASHBOARD', 'PARENT_PORTAL', 'ACADEMICS', 'AI_LEARNING', 'QUESTION_BANK', 'STUDENT_PORTFOLIO',
    'ATTENDANCE', 'EXAMINATIONS', 'FEES_FINANCE', 'LIBRARY', 'EVENTS', 'TRANSPORT', 'COMMUNICATION', 'PTM_MANAGEMENT',
  ],
  PARENT: [
    'DASHBOARD', 'PARENT_PORTAL', 'STUDENTS', 'STUDENT_PORTFOLIO', 'ATTENDANCE',
    'EXAMINATIONS', 'FEES_FINANCE', 'COMMUNICATION', 'TRANSPORT', 'EVENTS', 'PTM_MANAGEMENT', 'APPROVALS',
  ],
  RECEPTIONIST: [
    'DASHBOARD', 'CAMPUS_SAFETY', 'ADMISSIONS', 'COMMUNICATION', 'APPROVALS', 'DOCUMENT_TEMPLATES',
  ],
};

export function canAccessModule(role: UserRole, module: AppModule): boolean {
  const allowed = ROLE_MODULE_PERMISSIONS[role];
  return Boolean(allowed && allowed.includes(module));
}

export function hasPermission(
  user: SessionUser | null,
  module: AppModule,
  action: AppAction
): boolean {
  if (!user) return false;
  if (!canAccessModule(user.role, module)) return false;

  if (action === 'VIEW') return true;

  if (action === 'APPROVE') {
    return ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL', 'VICE_PRINCIPAL', 'HR_MANAGER', 'ACCOUNTANT', 'CLASS_TEACHER'].includes(
      user.role
    );
  }

  if (action === 'DELETE') {
    return ['SUPER_ADMIN', 'SCHOOL_ADMIN', 'PRINCIPAL'].includes(user.role);
  }

  if (action === 'CREATE' || action === 'EDIT') {
    if (['STUDENT', 'PARENT'].includes(user.role)) {
      return ['AI_LEARNING', 'PARENT_PORTAL', 'COMMUNICATION', 'EVENTS', 'APPROVALS'].includes(module);
    }
    return true;
  }

  return false;
}

export interface ModulePermissionSet {
  module: AppModule;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  isOverridden: boolean;
}

export const ALL_APP_MODULES: AppModule[] = [
  'DASHBOARD',
  'STUDENTS',
  'ADMISSIONS',
  'ATTENDANCE',
  'HR_MANAGEMENT',
  'ACADEMICS',
  'LESSON_PLANS',
  'EXAMINATIONS',
  'QUESTION_BANK',
  'FEES_FINANCE',
  'TRANSPORT',
  'LIBRARY',
  'INVENTORY',
  'HOSTEL',
  'CAMPUS_SAFETY',
  'HEALTH_CLINIC',
  'COMMUNICATION',
  'EVENTS',
  'PTM_MANAGEMENT',
  'PARENT_PORTAL',
  'STUDENT_PORTFOLIO',
  'CERTIFICATES',
  'LIFECYCLE',
  'COMMAND_CENTRE',
  'MULTI_CAMPUS',
  'APPROVALS',
  'NOTIFICATIONS_ENGINE',
  'DOCUMENT_TEMPLATES',
  'IMPORT_WIZARD',
  'REPORTS',
  'SECURITY_PRIVACY',
  'SETTINGS',
  'AUDIT_LOGS',
  'PLATFORM_ADMIN',
];

export function getDefaultPermissionSet(role: UserRole, module: AppModule): ModulePermissionSet {
  const dummyUser: SessionUser = {
    id: 'default',
    email: 'default@edvonest.com',
    username: 'default',
    role,
    firstName: 'Default',
    lastName: 'User',
  };
  return {
    module,
    canView: hasPermission(dummyUser, module, 'VIEW'),
    canCreate: hasPermission(dummyUser, module, 'CREATE'),
    canEdit: hasPermission(dummyUser, module, 'EDIT'),
    canDelete: hasPermission(dummyUser, module, 'DELETE'),
    canApprove: hasPermission(dummyUser, module, 'APPROVE'),
    isOverridden: false,
  };
}

/**
 * Resolves effective role permissions by merging DB RolePermissionOverride rows
 * with built-in ROLE_MODULE_PERMISSIONS defaults. SUPER_ADMIN is always unrestricted.
 */
export async function getEffectiveRoleMatrix(
  schoolId: string,
  role: UserRole
): Promise<ModulePermissionSet[]> {
  if (role === 'SUPER_ADMIN') {
    return ALL_APP_MODULES.map((module) => ({
      module,
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canApprove: true,
      isOverridden: false,
    }));
  }

  const overrides = await prisma.rolePermissionOverride.findMany({
    where: { schoolId, role },
  });
  const overrideMap = new Map(overrides.map((o) => [o.module, o]));

  return ALL_APP_MODULES.map((module) => {
    const ov = overrideMap.get(module);
    if (ov) {
      return {
        module,
        canView: ov.canView,
        canCreate: ov.canCreate,
        canEdit: ov.canEdit,
        canDelete: ov.canDelete,
        canApprove: ov.canApprove,
        isOverridden: true,
      };
    }
    return getDefaultPermissionSet(role, module);
  });
}

export async function hasEffectivePermission(
  user: SessionUser | null,
  module: AppModule,
  action: AppAction
): Promise<boolean> {
  if (!user) return false;
  if (user.role === 'SUPER_ADMIN') return true;

  const schoolId = user.schoolId || 'edvonest-main-school';
  try {
    const override = await prisma.rolePermissionOverride.findUnique({
      where: {
        schoolId_role_module: {
          schoolId,
          role: user.role,
          module,
        },
      },
    });
    if (override) {
      if (action === 'VIEW') return override.canView;
      if (action === 'CREATE') return override.canCreate;
      if (action === 'EDIT') return override.canEdit;
      if (action === 'DELETE') return override.canDelete;
      if (action === 'APPROVE') return override.canApprove;
    }
  } catch {
    // Fallback safely to built-in matrix if table unavailable
  }
  return hasPermission(user, module, action);
}
