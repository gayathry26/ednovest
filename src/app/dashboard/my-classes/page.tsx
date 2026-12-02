import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { MyClassesClient } from '@/components/teacher/MyClassesClient';

export const dynamic = 'force-dynamic';

export default async function MyClassesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return <MyClassesClient />;
}
