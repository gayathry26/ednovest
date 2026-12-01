import React from 'react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { canAccessModule } from '@/lib/permissions';
import { getInstitutionScope } from '@/lib/api/foundation';
import { redirect } from 'next/navigation';
import { SettingsClient } from './SettingsClient';

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'SETTINGS')) redirect('/dashboard');

  const { schoolId } = getInstitutionScope(user);
  const [school, branches] = await Promise.all([
    prisma.school.findUnique({ where: { id: schoolId } }).then((s) => s || prisma.school.findFirst()),
    prisma.campusBranch.findMany({
      where: { schoolId, isActive: true },
      orderBy: { name: 'asc' },
    }),
  ]);

  return <SettingsClient school={school} branches={branches} />;
}
