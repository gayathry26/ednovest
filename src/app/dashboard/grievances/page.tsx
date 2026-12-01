import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { GrievancesClient } from '@/components/grievances/GrievancesClient';

export default async function GrievancesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'COMMUNICATION')) {
    redirect('/dashboard');
  }

  return <GrievancesClient />;
}
