import React from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { StudentAccountsClient } from '@/components/student-accounts/StudentAccountsClient';

export const dynamic = 'force-dynamic';

export default async function StudentAccountsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const rbac = await resolveUserRbacContext(user);
  const allowed =
    rbac.isSuperAdmin ||
    hasRbacPermission(rbac.permissions, ['student_accounts.view', 'fees.view'], 'any');

  if (!allowed || !['SUPER_ADMIN', 'SCHOOL_ADMIN', 'ACCOUNTANT', 'PRINCIPAL'].includes(user.role)) {
    redirect('/dashboard/unauthorized');
  }

  return <StudentAccountsClient userRole={user.role} />;
}
