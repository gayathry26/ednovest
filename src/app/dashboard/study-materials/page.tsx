import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { StudyMaterialsClient } from '@/components/teacher/StudyMaterialsClient';

export const dynamic = 'force-dynamic';

export default async function StudyMaterialsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <StudyMaterialsClient />;
}
