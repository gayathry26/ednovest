import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { TeacherTimetableClient } from '@/components/timetable/TeacherTimetableClient';

export default async function MyTimetablePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  const ALLOWED_ROLES = [
    'TEACHER',
    'CLASS_TEACHER',
    'SUPER_ADMIN',
    'SCHOOL_ADMIN',
    'PRINCIPAL',
    'VICE_PRINCIPAL',
  ];
  if (!ALLOWED_ROLES.includes(user.role)) {
    redirect('/dashboard');
  }

  return <TeacherTimetableClient />;
}
