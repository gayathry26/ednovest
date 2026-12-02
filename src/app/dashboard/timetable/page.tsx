import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { redirect } from 'next/navigation';
import { TimetableClient } from './TimetableClient';

export default async function TimetablePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const rbac = await resolveUserRbacContext(user);
  if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'timetable.view')) {
    return (
      <AccessDenied
        title="Master Timetable Restricted"
        message="Master class timetable configuration is restricted to Administrators and Principals. Teachers can view their schedule in My Timetable."
        requiredPermission="timetable.view"
        currentRole={rbac.roleLabels.join(', ')}
      />
    );
  }

  return <TimetableClient userRole={user.role} />;
}
