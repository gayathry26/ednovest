import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { ParentPortalV2Client } from '@/components/parent-portal-v2/ParentPortalV2Client';

export default async function ParentPortalV2Page() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'PARENT_PORTAL') && user.role !== 'STUDENT') {
    redirect('/dashboard');
  }

  return <ParentPortalV2Client userRole={user.role} />;
}
