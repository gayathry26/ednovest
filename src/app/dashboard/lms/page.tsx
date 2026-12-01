import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { LmsHubClient } from '@/components/lms/LmsHubClient';

export default async function LmsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return <LmsHubClient userRole={user.role} />;
}
