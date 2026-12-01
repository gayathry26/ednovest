import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { SecurityPrivacyClient } from '@/components/security/SecurityPrivacyClient';

export default async function SecurityPrivacyPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'SECURITY_PRIVACY')) redirect('/dashboard');

  return <SecurityPrivacyClient />;
}
