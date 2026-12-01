import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { DocumentTemplatesClient } from '@/components/documents/DocumentTemplatesClient';

export default async function DocumentTemplatesPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'DOCUMENT_TEMPLATES')) redirect('/dashboard');

  return <DocumentTemplatesClient />;
}
