import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { RolePermissionManagerClient } from '@/components/rbac/RolePermissionManagerClient';

export const dynamic = 'force-dynamic';

export default async function RolesManagementPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const rbac = await resolveUserRbacContext(user);
  if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'roles.view')) {
    return (
      <AccessDenied
        title="Role & Permission Management Restricted"
        message="Only School Administrators and Super Administrators can manage enterprise roles and permissions."
        requiredPermission="roles.view"
        currentRole={rbac.roleLabels.join(', ')}
      />
    );
  }

  return <RolePermissionManagerClient />;
}
