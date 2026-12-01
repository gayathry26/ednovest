import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { AdmissionsV2Client } from '@/components/admissions-v2/AdmissionsV2Client';

export default async function AdmissionsV2Page() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'ADMISSIONS')) redirect('/dashboard');

  return <AdmissionsV2Client />;
}
