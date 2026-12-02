import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { ReportCardManagementClient } from '@/components/report-cards/ReportCardManagementClient';

export const dynamic = 'force-dynamic';

export default async function ReportCardsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const rbac = await resolveUserRbacContext(user);
  if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'exams.view')) {
    return (
      <AccessDenied
        title="Report Cards Restricted"
        message="You do not have permission to access Report Card Management."
        requiredPermission="exams.view"
        currentRole={rbac.roleLabels.join(', ')}
      />
    );
  }

  return <ReportCardManagementClient userRole={user.role} />;
}
