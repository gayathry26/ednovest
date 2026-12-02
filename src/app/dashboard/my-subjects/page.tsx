import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { MySubjectsClient } from '@/components/teacher/MySubjectsClient';

export const dynamic = 'force-dynamic';

export default async function MySubjectsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <MySubjectsClient />;
}
