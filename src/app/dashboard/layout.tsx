import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { resolveUserRbacContext } from '@/lib/rbac';
import { DashboardShell } from '@/components/layout/DashboardShell';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Dashboard | EDVONEST School ERP',
  description: 'Mobile-first Centralized School Management Operating System',
};

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  if (!user) {
    redirect('/login');
  }

  // Server-side RBAC resolution guarantees ZERO flash of unauthorized navigation items
  const rbac = await resolveUserRbacContext(user);

  return (
    <DashboardShell user={user} initialRbac={rbac}>
      {children}
    </DashboardShell>
  );
}
