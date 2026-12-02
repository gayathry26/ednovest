import React from 'react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { getInstitutionScope } from '@/lib/api/foundation';
import { redirect } from 'next/navigation';
import { SettingsClient } from './SettingsClient';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const rbac = await resolveUserRbacContext(user);
  if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'settings.view')) {
    return (
      <AccessDenied
        title="System Settings Restricted"
        message="School profile and system settings are restricted to School Administrators."
        requiredPermission="settings.view"
        currentRole={rbac.roleLabels.join(', ')}
      />
    );
  }

  const { schoolId } = getInstitutionScope(user);
  const [school, branches] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }).then((s) => s || prisma.school.findFirst()),
    prisma.campusBranch.findMany({
      where: { schoolId, isActive: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return <SettingsClient school={school} branches={branches} />;
}
