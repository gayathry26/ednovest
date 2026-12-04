import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { FeesV2Client } from '@/components/fees-v2/FeesV2Client';

export default async function FeesV2Page() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'FEES_FINANCE')) redirect('/dashboard');

  return <FeesV2Client userRole={user.role} />;
}
