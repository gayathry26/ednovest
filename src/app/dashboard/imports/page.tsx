import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { ImportWizard } from '@/components/imports/ImportWizard';

export default async function ImportsPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'IMPORT_WIZARD')) redirect('/dashboard');

  return <ImportWizard />;
}
