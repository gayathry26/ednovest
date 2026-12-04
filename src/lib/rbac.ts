import { NextResponse } from 'next/server';
import { prisma } from './db';
import { getCurrentUser, SessionUser, UserRole } from './auth';
import {
  ACCOUNTANT_NAVIGATION,
  ALL_SYSTEM_ROLES,
  CENTRAL_NAVIGATION,
  FACULTY_NAVIGATION,
  MATRIX_ACTIONS,
  MATRIX_MODULES,
  PARENT_NAVIGATION,
  PRINCIPAL_NAVIGATION,
  RbacDataScope,
  RbacNavItem,
  UserRbacContext,
  hasRbacPermission,
} from './rbac-types';

export * from './rbac-types';

interface PermissionDef {
  code: string;
  moduleName: string;
  action: string;
  description: string;
}

const GRANULAR_PERMISSIONS: PermissionDef[] = [
  { code: 'dashboard.view', moduleName: 'dashboard', action: 'view', description: 'Access primary role dashboard' },
  { code: 'student_accounts.view', moduleName: 'fees', action: 'view', description: 'View fee-only student accounts, balances, concessions and receipts' },
  { code: 'student_accounts.edit', moduleName: 'fees', action: 'edit', description: 'Update permitted financial fields and fee communications on student accounts' },
  { code: 'my_classes.view', moduleName: 'my_classes', action: 'view', description: 'View assigned classes, sections & enrolled students' },
  { code: 'my_subjects.view', moduleName: 'my_subjects', action: 'view', description: 'View assigned teaching subjects & syllabus' },
  { code: 'my_timetable.view', moduleName: 'my_timetable', action: 'view', description: 'View personal auto-synced teaching timetable' },

  { code: 'assignments.view', moduleName: 'assignments', action: 'view', description: 'View homework and assignments' },
  { code: 'assignments.create', moduleName: 'assignments', action: 'create', description: 'Create homework and assignments' },
  { code: 'assignments.edit', moduleName: 'assignments', action: 'edit', description: 'Edit homework and assignments' },
  { code: 'assignments.delete', moduleName: 'assignments', action: 'delete', description: 'Delete homework and assignments' },

  { code: 'study_materials.view', moduleName: 'study_materials', action: 'view', description: 'View study materials and notes' },
  { code: 'study_materials.create', moduleName: 'study_materials', action: 'create', description: 'Upload study materials and notes' },
  { code: 'study_materials.edit', moduleName: 'study_materials', action: 'edit', description: 'Edit study materials' },
  { code: 'study_materials.delete', moduleName: 'study_materials', action: 'delete', description: 'Delete study materials' },

  { code: 'lesson_plans.view', moduleName: 'lesson_plans', action: 'view', description: 'View lesson plans and syllabus pacing' },
  { code: 'lesson_plans.create', moduleName: 'lesson_plans', action: 'create', description: 'Create lesson plans' },
  { code: 'lesson_plans.edit', moduleName: 'lesson_plans', action: 'edit', description: 'Edit lesson plans' },
  { code: 'lesson_plans.delete', moduleName: 'lesson_plans', action: 'delete', description: 'Delete lesson plans' },

  { code: 'lms.view', moduleName: 'lms', action: 'view', description: 'Access LMS courses and live classes' },
  { code: 'lms.create', moduleName: 'lms', action: 'create', description: 'Create LMS courses and schedule live classes' },
  { code: 'lms.edit', moduleName: 'lms', action: 'edit', description: 'Edit LMS content' },

  { code: 'marks.enter', moduleName: 'exams', action: 'create', description: 'Enter student examination marks' },
  { code: 'marks.edit', moduleName: 'exams', action: 'edit', description: 'Edit draft/returned examination marks' },
  { code: 'marks.approve', moduleName: 'exams', action: 'approve', description: 'Approve, return or finalize examination marks' },

  { code: 'grievances.view', moduleName: 'grievances', action: 'view', description: 'Access parent-teacher chat & grievances' },
  { code: 'grievances.create', moduleName: 'grievances', action: 'create', description: 'Post responses in chat & grievances' },

  { code: 'inventory.view', moduleName: 'inventory', action: 'view', description: 'View campus inventory and assets' },
  { code: 'inventory.create', moduleName: 'inventory', action: 'create', description: 'Add inventory items or requests' },
  { code: 'inventory.edit', moduleName: 'inventory', action: 'edit', description: 'Update inventory records' },
  { code: 'inventory.delete', moduleName: 'inventory', action: 'delete', description: 'Delete inventory records' },

  { code: 'hostel.view', moduleName: 'hostel', action: 'view', description: 'View hostel wings and allocations' },
  { code: 'hostel.create', moduleName: 'hostel', action: 'create', description: 'Create hostel allocations' },
  { code: 'hostel.edit', moduleName: 'hostel', action: 'edit', description: 'Edit hostel allocations' },

  { code: 'safety.view', moduleName: 'safety', action: 'view', description: 'View campus safety, gate logs and clinic' },
  { code: 'safety.create', moduleName: 'safety', action: 'create', description: 'Log visitor passes and incidents' },
  { code: 'safety.edit', moduleName: 'safety', action: 'edit', description: 'Manage campus safety records' },

  { code: 'discipline.view', moduleName: 'discipline', action: 'view', description: 'View student discipline & conduct records' },
  { code: 'discipline.create', moduleName: 'discipline', action: 'create', description: 'Log student conduct incidents' },
  { code: 'discipline.edit', moduleName: 'discipline', action: 'edit', description: 'Resolve or update discipline records' },

  { code: 'alumni.view', moduleName: 'alumni', action: 'view', description: 'View alumni directory' },
  { code: 'alumni.edit', moduleName: 'alumni', action: 'edit', description: 'Manage alumni records' },

  { code: 'parent_portal.view', moduleName: 'parent_portal', action: 'view', description: 'Access Parent Portal' },

  // Dedicated Parent / Guardian Portal Permissions (strictly isolated from Admin/Staff ERP permissions)
  { code: 'parent.dashboard.view', moduleName: 'parent_portal', action: 'view', description: 'View dedicated Parent Dashboard' },
  { code: 'parent.children.view', moduleName: 'parent_portal', action: 'view', description: 'View linked children profiles' },
  { code: 'parent.attendance.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child daily attendance' },
  { code: 'parent.timetable.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child weekly timetable' },
  { code: 'parent.homework.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child homework & assignments' },
  { code: 'parent.activities.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child class activities & syllabus' },
  { code: 'parent.exams.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child examination schedule' },
  { code: 'parent.results.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child published exam results' },
  { code: 'parent.report_cards.view', moduleName: 'parent_portal', action: 'view', description: 'View and download linked child published report cards' },
  { code: 'parent.progress.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child academic progress analytics' },
  { code: 'parent.fees.view', moduleName: 'parent_portal', action: 'view', description: 'View linked child fee balances and payment history' },
  { code: 'parent.fees.pay', moduleName: 'parent_portal', action: 'create', description: 'Pay linked child fee dues online' },
  { code: 'parent.receipts.download', moduleName: 'parent_portal', action: 'export', description: 'Download official child fee receipts' },
  { code: 'parent.announcements.view', moduleName: 'parent_portal', action: 'view', description: 'View school announcements and circulars' },
  { code: 'parent.events.view', moduleName: 'parent_portal', action: 'view', description: 'View school events and holidays' },
  { code: 'parent.communication.manage', moduleName: 'parent_portal', action: 'create', description: 'Send/receive school communication and submit leave applications' },
  { code: 'parent.leave.submit', moduleName: 'parent_portal', action: 'create', description: 'Submit leave applications for linked children' },
  { code: 'parent.grievances.manage', moduleName: 'parent_portal', action: 'create', description: 'Submit and track parent grievances and requests' },
  { code: 'parent.transport.view', moduleName: 'parent_portal', action: 'view', description: 'View assigned route and school bus details for linked children' },
  { code: 'parent.transport.gps', moduleName: 'parent_portal', action: 'view', description: 'View live bus GPS tracking when configured and enabled' },
  { code: 'parent.profile.manage', moduleName: 'parent_portal', action: 'edit', description: 'Manage guardian profile, notification preferences and password' },

  { code: 'approvals.view', moduleName: 'approvals', action: 'view', description: 'View approval workflow inbox' },
  { code: 'approvals.approve', moduleName: 'approvals', action: 'approve', description: 'Approve or reject workflow items' },

  { code: 'notifications.view', moduleName: 'notifications', action: 'view', description: 'View notification templates and logs' },
  { code: 'notifications.create', moduleName: 'notifications', action: 'create', description: 'Dispatch notifications' },

  { code: 'documents.view', moduleName: 'documents', action: 'view', description: 'View official document templates' },
  { code: 'documents.create', moduleName: 'documents', action: 'create', description: 'Generate certificates and receipts' },

  { code: 'imports.view', moduleName: 'imports', action: 'view', description: 'View bulk CSV import wizard' },
  { code: 'imports.create', moduleName: 'imports', action: 'create', description: 'Run bulk CSV imports' },

  { code: 'reports.view', moduleName: 'reports', action: 'view', description: 'View analytics reports and management alerts' },
  { code: 'reports.export', moduleName: 'reports', action: 'export', description: 'Export institutional reports' },

  { code: 'security.view', moduleName: 'security', action: 'view', description: 'View security, sessions & DPDP settings' },
  { code: 'security.edit', moduleName: 'security', action: 'edit', description: 'Modify security & DPDP configurations' },

  { code: 'roles.view', moduleName: 'settings', action: 'view', description: 'View RBAC roles and permission matrix' },
  { code: 'roles.edit', moduleName: 'settings', action: 'edit', description: 'Modify RBAC roles, permissions & user overrides' },
  { code: 'audit_logs.view', moduleName: 'settings', action: 'view', description: 'Inspect system audit trail logs' },
];

export function getAllPermissionDefinitions(): PermissionDef[] {
  const defs: PermissionDef[] = [];
  for (const mod of MATRIX_MODULES) {
    for (const act of MATRIX_ACTIONS) {
      defs.push({
        code: `${mod.key}.${act}`,
        moduleName: mod.key,
        action: act,
        description: `${act.charAt(0).toUpperCase() + act.slice(1)} access for ${mod.label}`,
      });
    }
  }
  const seen = new Set(defs.map((d) => d.code));
  for (const g of GRANULAR_PERMISSIONS) {
    if (!seen.has(g.code)) {
      defs.push(g);
      seen.add(g.code);
    }
  }
  return defs;
}

const ALL_PERMISSION_CODES = getAllPermissionDefinitions().map((d) => d.code);

function expandModuleActions(modules: string[], actions: string[]): string[] {
  const out: string[] = [];
  for (const m of modules) {
    for (const a of actions) {
      out.push(`${m}.${a}`);
    }
  }
  return out;
}

/**
 * Default baseline permissions per system role.
 * Stored in `role_permissions` on initial seed and dynamically editable by School Admin / Super Admin.
 */
export const DEFAULT_ROLE_PERMISSIONS: Record<string, string[]> = {
  SUPER_ADMIN: [...ALL_PERMISSION_CODES],

  SCHOOL_ADMIN: [...ALL_PERMISSION_CODES],

  // STRICT POLICY: PRINCIPAL = COMPLETE VIEW-ONLY ACCESS (ZERO WRITE PERMISSIONS)
  PRINCIPAL: [
    'dashboard.view',
    'students.view',
    'admissions.view',
    'academics.view',
    'attendance.view',
    'timetable.view',
    'exams.view',
    'fees.view',
    'hr.view',
    'inventory.view',
    'library.view',
    'transport.view',
    'hostel.view',
    'safety.view',
    'discipline.view',
    'alumni.view',
    'communication.view',
    'documents.view',
    'approvals.view',
    'reports.view',
    'audit_logs.view',
  ],

  VICE_PRINCIPAL: [
    'dashboard.view',
    'students.view',
    'academics.view',
    'attendance.view',
    'timetable.view',
    'exams.view',
    'communication.view',
    'reports.view',
  ],

  // STRICT POLICY: FACULTY = ASSIGNED CLASSROOM & SUBJECT ACCESS ONLY
  TEACHER: [
    'dashboard.view',
    'my_classes.view',
    'my_timetable.view',
    'my_subjects.view',
    'attendance.view', 'attendance.create', 'attendance.edit',
    'assignments.view', 'assignments.create', 'assignments.edit',
    'study_materials.view', 'study_materials.create', 'study_materials.edit',
    'lesson_plans.view', 'lesson_plans.create', 'lesson_plans.edit',
    'exams.view', 'exams.create', 'exams.edit',
    'marks.enter', 'marks.edit',
    'lms.view', 'lms.create', 'lms.edit',
  ],

  CLASS_TEACHER: [
    'dashboard.view',
    'my_classes.view',
    'my_timetable.view',
    'my_subjects.view',
    'attendance.view', 'attendance.create', 'attendance.edit',
    'assignments.view', 'assignments.create', 'assignments.edit',
    'study_materials.view', 'study_materials.create', 'study_materials.edit',
    'lesson_plans.view', 'lesson_plans.create', 'lesson_plans.edit',
    'exams.view', 'exams.create', 'exams.edit',
    'marks.enter', 'marks.edit',
    'lms.view', 'lms.create', 'lms.edit',
  ],

  // STRICT POLICY: ACCOUNTANT = STUDENT FEE ACCOUNTS & FINANCE ONLY (ZERO SIS / STUDENT DIRECTORY ACCESS)
  ACCOUNTANT: [
    'dashboard.view',
    'student_accounts.view',
    'student_accounts.edit',
    ...expandModuleActions(['fees'], ['view', 'create', 'edit', 'approve', 'export']),
  ],

  LIBRARIAN: [
    'dashboard.view',
    ...expandModuleActions(['library'], ['view', 'create', 'edit', 'delete', 'export']),
    'inventory.view', 'inventory.create', 'inventory.edit',
    'communication.view',
  ],

  TRANSPORT_MANAGER: [
    'dashboard.view',
    ...expandModuleActions(['transport'], ['view', 'create', 'edit', 'delete', 'export']),
    'safety.view', 'safety.create', 'safety.edit',
    'inventory.view',
    'communication.view', 'communication.create',
    'reports.view', 'reports.export',
  ],

  HR_MANAGER: [
    'dashboard.view',
    ...expandModuleActions(['hr'], ['view', 'create', 'edit', 'delete', 'approve', 'export']),
    'attendance.view', 'attendance.export',
    'communication.view', 'communication.create',
    'approvals.view', 'approvals.approve',
    'documents.view', 'documents.create',
    'reports.view', 'reports.export',
  ],

  COUNSELLOR: [
    'dashboard.view',
    'students.view',
    'safety.view', 'safety.create',
    'discipline.view', 'discipline.create', 'discipline.edit',
    'communication.view', 'communication.create',
    'grievances.view', 'grievances.create',
  ],

  NURSE: [
    'dashboard.view',
    'students.view',
    'safety.view', 'safety.create', 'safety.edit',
    'communication.view',
  ],

  RECEPTIONIST: [
    'dashboard.view',
    'admissions.view', 'admissions.create', 'admissions.edit',
    'safety.view', 'safety.create',
    'communication.view',
    'documents.view',
  ],

  TRANSPORT_STAFF: [
    'dashboard.view',
    'transport.view',
    'safety.view', 'safety.create',
  ],

  // STRICT POLICY: PARENT = DEDICATED GUARDIAN PORTAL ONLY (ZERO ADMIN/STAFF ERP PERMISSIONS)
  PARENT: [
    'dashboard.view',
    'parent_portal.view',
    'parent.dashboard.view',
    'parent.children.view',
    'parent.attendance.view',
    'parent.timetable.view',
    'parent.homework.view',
    'parent.activities.view',
    'parent.exams.view',
    'parent.results.view',
    'parent.report_cards.view',
    'parent.progress.view',
    'parent.fees.view',
    'parent.fees.pay',
    'parent.receipts.download',
    'parent.announcements.view',
    'parent.events.view',
    'parent.communication.manage',
    'parent.leave.submit',
    'parent.grievances.manage',
    'parent.transport.view',
    'parent.profile.manage',
  ],

  STUDENT: [
    'dashboard.view',
    'my_timetable.view',
    'attendance.view',
    'assignments.view',
    'study_materials.view',
    'exams.view',
    'lms.view',
    'communication.view',
  ],
};

// -------------------------------------------------------------
// IN-MEMORY CACHE + SEED TRACKING
// -------------------------------------------------------------

const seededSchools = new Set<string>();
const seedPromises = new Map<string, Promise<void>>();

interface CachedContext {
  ctx: UserRbacContext;
  expiresAt: number;
}
const rbacCache = new Map<string, CachedContext>();
const RBAC_CACHE_TTL_MS = 30_000;

export function invalidateRbacCache(schoolId?: string, userId?: string): void {
  if (!schoolId && !userId) {
    rbacCache.clear();
    return;
  }
  for (const key of rbacCache.keys()) {
    if (userId && key.includes(`:${userId}:`)) {
      rbacCache.delete(key);
    } else if (!userId && schoolId && key.startsWith(`${schoolId}:`)) {
      rbacCache.delete(key);
    }
  }
}

/**
 * Idempotently seeds roles, permissions, role_permissions, and module_configurations
 * in MySQL for the given institution. Safe under concurrency.
 */
export async function ensureRbacSeeded(schoolId = 'edvonest-main-school'): Promise<void> {
  if (seededSchools.has(schoolId)) return;
  const existingPromise = seedPromises.get(schoolId);
  if (existingPromise) return existingPromise;

  const work = (async () => {
    try {
      const permDefs = getAllPermissionDefinitions();

      // 1. Seed permissions (global catalog)
      await prisma.rbacPermission.createMany({
        data: permDefs.map((p) => ({
          permissionCode: p.code,
          moduleName: p.moduleName,
          action: p.action,
          description: p.description,
        })),
        skipDuplicates: true,
      });

      // 2. Seed roles for school
      await prisma.rbacRole.createMany({
        data: ALL_SYSTEM_ROLES.map((r) => ({
          schoolId,
          roleName: r.name,
          roleCode: r.code,
          description: r.description,
          isSystemRole: true,
          status: 'ACTIVE',
        })),
        skipDuplicates: true,
      });

      // 3. Seed module_configurations for school
      await prisma.rbacModuleConfig.createMany({
        data: CENTRAL_NAVIGATION.map((nav) => ({
          schoolId,
          moduleKey: nav.id,
          displayName: nav.label,
          section: nav.section,
          routePath: nav.href,
          isEnabled: true,
          sortOrder: nav.sortOrder,
        })),
        skipDuplicates: true,
      });

      // 4. Seed default role_permissions ONLY for roles that have 0 role_permissions yet
      const [dbRoles, dbPerms] = await Promise.all([
        prisma.rbacRole.findMany({
          where: { schoolId },
          include: { _count: { select: { rolePermissions: true } } },
        }),
        prisma.rbacPermission.findMany({
          select: { id: true, permissionCode: true },
        }),
      ]);

      const permIdByCode = new Map(dbPerms.map((p) => [p.permissionCode, p.id]));
      const rolePermRows: Array<{ roleId: string; permissionId: string; isAllowed: boolean }> = [];

      for (const role of dbRoles) {
        if (role._count.rolePermissions > 0) continue;
        const defaults = DEFAULT_ROLE_PERMISSIONS[role.roleCode] || ['dashboard.view'];
        for (const code of defaults) {
          const permId = permIdByCode.get(code);
          if (permId) {
            rolePermRows.push({
              roleId: role.id,
              permissionId: permId,
              isAllowed: true,
            });
          }
        }
      }

      if (rolePermRows.length > 0) {
        await prisma.rbacRolePermission.createMany({
          data: rolePermRows,
          skipDuplicates: true,
        });
      }

      seededSchools.add(schoolId);
    } finally {
      seedPromises.delete(schoolId);
    }
  })();

  seedPromises.set(schoolId, work);
  return work;
}

// -------------------------------------------------------------
// 3-LEVEL RBAC CONTEXT RESOLVER
// -------------------------------------------------------------

async function resolveDataScope(
  user: SessionUser,
  schoolId: string,
  effectiveRoles: string[]
): Promise<RbacDataScope> {
  const currentYear = await prisma.academicYear.findFirst({
    where: { schoolId, isCurrent: true },
    select: { id: true, name: true },
  });

  const isPlatform = effectiveRoles.includes('SUPER_ADMIN');
  const isInstitution =
    isPlatform ||
    effectiveRoles.some((r) =>
      [
        'SCHOOL_ADMIN',
        'PRINCIPAL',
        'VICE_PRINCIPAL',
        'ACCOUNTANT',
        'HR_MANAGER',
        'LIBRARIAN',
        'TRANSPORT_MANAGER',
        'RECEPTIONIST',
      ].includes(r)
    );

  const isTeacher =
    !isInstitution &&
    effectiveRoles.some((r) => ['TEACHER', 'CLASS_TEACHER', 'CLASS_ADVISOR'].includes(r));

  let assignedClassIds: string[] = [];
  let assignedSectionIds: string[] = [];
  let assignedSubjectIds: string[] = [];
  let advisorSectionIds: string[] = [];
  let departmentName: string | null = null;
  let teacherProfileId: string | null = user.teacherProfileId || null;

  if (teacherProfileId || isTeacher) {
    const teacherProfile = await prisma.teacherProfile.findFirst({
      where: teacherProfileId ? { id: teacherProfileId } : { userId: user.id },
      select: {
        id: true,
        department: { select: { name: true } },
        teacherSubjects: { select: { subjectId: true } },
        teacherAllocations: {
          select: { classId: true, sectionId: true, subjectId: true },
        },
        sections: {
          where: { isActive: true },
          select: { id: true, classId: true },
        },
      },
    });

    if (teacherProfile) {
      teacherProfileId = teacherProfile.id;
      departmentName = teacherProfile.department?.name || null;

      const classSet = new Set<string>();
      const sectionSet = new Set<string>();
      const subjectSet = new Set<string>();
      const advisorSet = new Set<string>();

      for (const s of teacherProfile.teacherSubjects) subjectSet.add(s.subjectId);
      for (const alloc of teacherProfile.teacherAllocations) {
        if (alloc.classId) classSet.add(alloc.classId);
        if (alloc.sectionId) sectionSet.add(alloc.sectionId);
        if (alloc.subjectId) subjectSet.add(alloc.subjectId);
      }
      for (const sec of teacherProfile.sections) {
        advisorSet.add(sec.id);
        sectionSet.add(sec.id);
        classSet.add(sec.classId);
      }

      // Strict Assignment Rule: Faculty data scope derives exclusively from active TeacherAllocation
      // and Section.classTeacherId (Class Advisor) assignments — never from historical timetable entries.
      // Removing an allocation immediately revokes access on the very next request.

      assignedClassIds = Array.from(classSet);
      assignedSectionIds = Array.from(sectionSet);
      assignedSubjectIds = Array.from(subjectSet);
      advisorSectionIds = Array.from(advisorSet);
    }
  }

  return {
    level: isPlatform
      ? 'PLATFORM'
      : isInstitution
        ? 'INSTITUTION'
        : isTeacher
          ? 'ASSIGNED_CLASSES'
          : 'SELF',
    schoolId,
    academicYearId: currentYear?.id || null,
    academicYearName: currentYear?.name || null,
    teacherProfileId,
    studentProfileId: user.studentProfileId || null,
    parentProfileId: user.parentProfileId || null,
    assignedClassIds,
    assignedSectionIds,
    assignedSubjectIds,
    advisorSectionIds,
    departmentName,
  };
}

function filterNavigationForPermissions(
  permSet: Set<string>,
  disabledModuleKeys: Set<string>,
  opts: {
    isSuperAdmin: boolean;
    isPrincipalReadOnly: boolean;
    isAccountant: boolean;
    isParent: boolean;
    isTeacherLike: boolean;
    gpsEnabled?: boolean;
  }
): RbacNavItem[] {
  // Select exact role-specific navigation layout so unauthorized modules never appear in UI
  let sourceNav = CENTRAL_NAVIGATION;
  if (opts.isPrincipalReadOnly) {
    sourceNav = PRINCIPAL_NAVIGATION;
  } else if (opts.isAccountant) {
    sourceNav = ACCOUNTANT_NAVIGATION;
  } else if (opts.isParent) {
    sourceNav = PARENT_NAVIGATION;
  } else if (opts.isTeacherLike) {
    sourceNav = FACULTY_NAVIGATION;
  }

  return sourceNav
    .filter((item) => {
      if (item.id === 'parent-bus-tracking' && !opts.gpsEnabled) return false;
      if (!opts.isSuperAdmin && disabledModuleKeys.has(item.id)) return false;
      if (opts.isSuperAdmin) {
        if (item.excludePermissions && item.excludePermissions.length > 0) return false;
        return true;
      }
      if (item.excludePermissions && item.excludePermissions.some((p) => permSet.has(p))) {
        return false;
      }
      if (item.anyPermissions && item.anyPermissions.length > 0) {
        return hasRbacPermission(permSet, item.anyPermissions, 'any');
      }
      return hasRbacPermission(permSet, item.requiredPermission);
    })
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function resolveUserRbacContext(
  user: SessionUser,
  options?: { bypassCache?: boolean }
): Promise<UserRbacContext> {
  const schoolId = user.schoolId || 'edvonest-main-school';
  const cacheKey = `${schoolId}:${user.id}:${user.role}`;

  // Note: For Faculty/Teachers we always refresh live assignment scope so removing an assignment revokes access immediately!
  const isFacultyRole = ['TEACHER', 'CLASS_TEACHER'].includes(user.role);

  if (!options?.bypassCache && !isFacultyRole) {
    const cached = rbacCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.ctx;
    }
  }

  await ensureRbacSeeded(schoolId);

  // Fetch user's additional roles, user-level permission overrides, and disabled module configs
  const [extraUserRoles, userOverrides, moduleConfigs] = await Promise.all([
    prisma.rbacUserRole.findMany({
      where: { userId: user.id, institutionId: schoolId },
      include: { role: { select: { id: true, roleCode: true, roleName: true, status: true } } },
    }),
    prisma.rbacUserPermission.findMany({
      where: { userId: user.id },
      include: { permission: { select: { permissionCode: true } } },
    }),
    prisma.rbacModuleConfig.findMany({
      where: { schoolId, isEnabled: false },
      select: { moduleKey: true },
    }),
  ]);

  const roleCodesSet = new Set<string>([user.role]);
  for (const ur of extraUserRoles) {
    if (ur.role.status === 'ACTIVE') {
      roleCodesSet.add(ur.role.roleCode);
    }
  }
  const effectiveRoles = Array.from(roleCodesSet);
  const isSuperAdmin = effectiveRoles.includes('SUPER_ADMIN');
  const isSchoolAdmin = isSuperAdmin || effectiveRoles.includes('SCHOOL_ADMIN');
  const isPrincipalReadOnly = !isSchoolAdmin && effectiveRoles.includes('PRINCIPAL');
  const isAccountant = !isSchoolAdmin && !isPrincipalReadOnly && effectiveRoles.includes('ACCOUNTANT');
  const isParent = !isSchoolAdmin && !isPrincipalReadOnly && !isAccountant && effectiveRoles.includes('PARENT');

  // Resolve Level 1 (Role Permissions from DB)
  const permSet = new Set<string>();
  const roleLabels: string[] = [];

  if (isSuperAdmin) {
    permSet.add('*');
    for (const c of ALL_PERMISSION_CODES) permSet.add(c);
    roleLabels.push('Super Admin');
  } else {
    const dbRoles = await prisma.rbacRole.findMany({
      where: {
        schoolId,
        roleCode: { in: effectiveRoles },
        status: 'ACTIVE',
      },
      include: {
        rolePermissions: {
          where: { isAllowed: true },
          include: { permission: { select: { permissionCode: true } } },
        },
      },
    });

    for (const r of dbRoles) {
      roleLabels.push(r.roleName);
      for (const rp of r.rolePermissions) {
        permSet.add(rp.permission.permissionCode);
      }
    }

    // Always allow dashboard.view for authenticated active users
    permSet.add('dashboard.view');

    // Resolve Level 2 (User Permission Overrides — grant or revoke explicitly)
    for (const ov of userOverrides) {
      const code = ov.permission.permissionCode;
      if (ov.isAllowed) {
        permSet.add(code);
      } else {
        permSet.delete(code);
      }
    }

    // Hard server-side invariant: PRINCIPAL is strictly VIEW-ONLY (strip any non-.view permission)
    if (isPrincipalReadOnly) {
      for (const p of Array.from(permSet)) {
        if (!p.endsWith('.view') || p.startsWith('settings.') || p.startsWith('roles.') || p.startsWith('security.') || p.startsWith('imports.')) {
          permSet.delete(p);
        }
      }
    }

    // Hard server-side invariant: PARENT holds ONLY parent.* permissions (ZERO Admin/Staff ERP permissions)
    if (isParent) {
      for (const p of Array.from(permSet)) {
        if (p !== 'dashboard.view' && p !== 'parent_portal.view' && !p.startsWith('parent.')) {
          permSet.delete(p);
        }
      }
    }
  }

  // Resolve Level 3 (Data Scope — live DB query for faculty class/section/subject assignments)
  const dataScope = await resolveDataScope(user, schoolId, effectiveRoles);
  const isClassAdvisor =
    effectiveRoles.includes('CLASS_TEACHER') ||
    effectiveRoles.includes('CLASS_ADVISOR') ||
    dataScope.advisorSectionIds.length > 0;

  const isTeacherLike =
    !isSchoolAdmin &&
    !isPrincipalReadOnly &&
    !isAccountant &&
    !isParent &&
    !effectiveRoles.includes('VICE_PRINCIPAL') &&
    effectiveRoles.some((r) => ['TEACHER', 'CLASS_TEACHER', 'CLASS_ADVISOR'].includes(r));

  // Check if school has GPS bus tracking configured & enabled when resolving Parent navigation
  let gpsEnabled = false;
  if (isParent) {
    const gpsCount = await prisma.vehicle.count({
      where: {
        gpsDeviceId: { not: null },
      },
    });
    gpsEnabled = gpsCount > 0;
    if (gpsEnabled) {
      permSet.add('parent.transport.gps');
    } else {
      permSet.delete('parent.transport.gps');
    }
  }

  const disabledModuleKeys = new Set(moduleConfigs.map((m) => m.moduleKey));
  const navigation = filterNavigationForPermissions(permSet, disabledModuleKeys, {
    isSuperAdmin,
    isPrincipalReadOnly,
    isAccountant,
    isParent,
    isTeacherLike,
    gpsEnabled,
  });

  const ctx: UserRbacContext = {
    userId: user.id,
    primaryRole: user.role,
    roles: effectiveRoles,
    roleLabels: roleLabels.length > 0 ? roleLabels : [user.role.replace(/_/g, ' ')],
    schoolId,
    isSuperAdmin,
    isSchoolAdmin,
    isPrincipalReadOnly,
    isAccountant,
    isParent,
    isTeacherLike,
    isClassAdvisor,
    permissions: Array.from(permSet).filter((p) => p !== '*').sort(),
    userOverrides: userOverrides.map((ov) => ({
      permissionCode: ov.permission.permissionCode,
      isAllowed: ov.isAllowed,
      reason: ov.reason,
    })),
    navigation,
    dataScope,
    resolvedAt: new Date().toISOString(),
  };

  if (!isFacultyRole) {
    rbacCache.set(cacheKey, { ctx, expiresAt: Date.now() + RBAC_CACHE_TTL_MS });
  }
  return ctx;
}

// -------------------------------------------------------------
// BACKEND AUTHORIZATION MIDDLEWARE & SECURITY GUARDS
// -------------------------------------------------------------

export async function logRbacAudit(
  user: SessionUser,
  action: string,
  entityType: string,
  entityId: string | null,
  details: Record<string, unknown>
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: user.id,
        schoolId: user.schoolId || 'edvonest-main-school',
        action,
        module: entityType,
        recordId: entityId || undefined,
        newValue: JSON.stringify(details),
      },
    });
  } catch (err) {
    console.error('[RBAC AuditLog] failed:', err);
  }
}

export async function requireRbacPermission(
  required: string | string[],
  options?: {
    mode?: 'any' | 'all';
    logDenied?: boolean;
    resourceLabel?: string;
  }
): Promise<
  | { user: SessionUser; rbac: UserRbacContext; error: null }
  | { user: null; rbac: null; error: NextResponse }
> {
  const user = await getCurrentUser();
  if (!user) {
    return {
      user: null,
      rbac: null,
      error: NextResponse.json(
        { error: 'Authentication required. Please sign in.' },
        { status: 401 }
      ),
    };
  }

  const rbac = await resolveUserRbacContext(user);
  const allowed =
    rbac.isSuperAdmin ||
    hasRbacPermission(rbac.permissions, required, options?.mode || 'any');

  if (!allowed) {
    const reqList = Array.isArray(required) ? required : [required];
    if (options?.logDenied !== false) {
      await logRbacAudit(user, 'ACCESS_DENIED', options?.resourceLabel || 'RBAC_GUARD', null, {
        role: user.role,
        effectiveRoles: rbac.roles,
        requiredPermissions: reqList,
      });
    }
    return {
      user: null,
      rbac: null,
      error: NextResponse.json(
        {
          error: 'Forbidden: You do not have permission to access this resource.',
          code: 'RBAC_FORBIDDEN',
          requiredPermissions: reqList,
          currentRole: user.role,
        },
        { status: 403 }
      ),
    };
  }

  return { user, rbac, error: null };
}

/**
 * Enforces Level 3 Data Scope for Teachers / Class Advisors.
 * Admins & Principals pass through within their institution.
 */
export function assertTeacherScopeAccess(
  rbac: UserRbacContext,
  target: {
    classId?: string | null;
    sectionId?: string | null;
    subjectId?: string | null;
    teacherProfileId?: string | null;
  }
): NextResponse | null {
  if (rbac.dataScope.level === 'PLATFORM' || rbac.dataScope.level === 'INSTITUTION') {
    return null;
  }

  if (
    target.teacherProfileId &&
    rbac.dataScope.teacherProfileId &&
    target.teacherProfileId !== rbac.dataScope.teacherProfileId
  ) {
    return NextResponse.json(
      {
        error: 'Forbidden: You can only view or manage your own faculty records.',
        code: 'RBAC_SCOPE_VIOLATION',
      },
      { status: 403 }
    );
  }

  if (target.sectionId && !rbac.dataScope.assignedSectionIds.includes(target.sectionId)) {
    return NextResponse.json(
      {
        error: 'Forbidden: You are not assigned to this class section.',
        code: 'RBAC_SECTION_SCOPE_VIOLATION',
      },
      { status: 403 }
    );
  }

  if (target.classId && !rbac.dataScope.assignedClassIds.includes(target.classId)) {
    return NextResponse.json(
      {
        error: 'Forbidden: You are not assigned to this class.',
        code: 'RBAC_CLASS_SCOPE_VIOLATION',
      },
      { status: 403 }
    );
  }

  if (target.subjectId && !rbac.dataScope.assignedSubjectIds.includes(target.subjectId)) {
    return NextResponse.json(
      {
        error: 'Forbidden: You are not assigned to teach this subject.',
        code: 'RBAC_SUBJECT_SCOPE_VIOLATION',
      },
      { status: 403 }
    );
  }

  return null;
}

/**
 * Prevents cross-institution (IDOR) data leaks.
 */
export function assertTenantIsolation(
  rbac: UserRbacContext,
  targetSchoolId: string | null | undefined
): NextResponse | null {
  if (rbac.isSuperAdmin) return null;
  if (!targetSchoolId) return null;
  if (targetSchoolId !== rbac.schoolId) {
    return NextResponse.json(
      {
        error: 'Forbidden: Cross-institution access is strictly prohibited.',
        code: 'RBAC_TENANT_ISOLATION',
      },
      { status: 403 }
    );
  }
  return null;
}

/**
 * Guarantees the last active Super Admin (or School Admin if no Super Admin exists)
 * can never be demoted, deactivated, or stripped of admin role.
 */
export async function assertLastSuperAdminSafe(
  targetUserId: string,
  opts: { nextRole?: string; nextIsActive?: boolean }
): Promise<NextResponse | null> {
  const targetUser = await prisma.user.findUnique({
    where: { id: targetUserId },
    select: { id: true, role: true, isActive: true, schoolId: true },
  });
  if (!targetUser) return null;

  const isLosingSuperAdmin =
    targetUser.role === 'SUPER_ADMIN' &&
    ((opts.nextRole && opts.nextRole !== 'SUPER_ADMIN') || opts.nextIsActive === false);

  if (isLosingSuperAdmin) {
    const otherSuperAdmins = await prisma.user.count({
      where: {
        role: 'SUPER_ADMIN',
        isActive: true,
        id: { not: targetUserId },
      },
    });
    if (otherSuperAdmins === 0) {
      return NextResponse.json(
        {
          error: 'Operation blocked: Cannot demote or deactivate the last active Super Admin.',
          code: 'LAST_SUPER_ADMIN_PROTECTED',
        },
        { status: 400 }
      );
    }
  }

  const isLosingSchoolAdmin =
    targetUser.role === 'SCHOOL_ADMIN' &&
    ((opts.nextRole && !['SCHOOL_ADMIN', 'SUPER_ADMIN'].includes(opts.nextRole)) ||
      opts.nextIsActive === false);

  if (isLosingSchoolAdmin && targetUser.schoolId) {
    const otherAdmins = await prisma.user.count({
      where: {
        schoolId: targetUser.schoolId,
        role: { in: ['SUPER_ADMIN', 'SCHOOL_ADMIN'] },
        isActive: true,
        id: { not: targetUserId },
      },
    });
    if (otherAdmins === 0) {
      return NextResponse.json(
        {
          error: 'Operation blocked: Cannot demote or deactivate the last active School Administrator for this institution.',
          code: 'LAST_ADMIN_PROTECTED',
        },
        { status: 400 }
      );
    }
  }

  return null;
}
