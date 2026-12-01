import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { AlumniClient } from '@/components/alumni/AlumniClient';

export default async function AlumniPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return <AlumniClient userRole={user.role} />;
}
