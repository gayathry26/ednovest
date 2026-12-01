import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { ApprovalsClient } from '@/components/approvals/ApprovalsClient';

export default async function ApprovalsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'APPROVALS')) redirect('/dashboard');

  return <ApprovalsClient userRole={user.role} />;
}
