import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { DisciplineClient } from '@/components/discipline/DisciplineClient';

export default async function DisciplinePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return <DisciplineClient userRole={user.role} />;
}
