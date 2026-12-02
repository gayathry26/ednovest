import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { redirect } from 'next/navigation';
import { TimetableClient } from './TimetableClient';

export default async function TimetablePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (user.role === 'TEACHER' || user.role === 'CLASS_TEACHER') {
    redirect('/dashboard/my-timetable');
  }
  if (!canAccessModule(user.role, 'ACADEMICS')) redirect('/dashboard');

  return <TimetableClient userRole={user.role} />;
}
