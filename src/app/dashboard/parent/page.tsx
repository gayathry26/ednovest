import React, { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { ParentPortalWorkspace } from '@/components/parent-portal/ParentPortalWorkspace';

export const dynamic = 'force-dynamic';

export default async function ParentPortalPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  // Strict server-side role isolation: ONLY PARENT users enter the Parent Portal
  if (user.role !== 'PARENT') {
    redirect('/dashboard/unauthorized');
  }

  return (
    <Suspense
      fallback={
        <div className="p-8 bg-white rounded-2xl border border-[#ECEEF4] text-sm text-[#6B7280]">
          Loading Parent Portal...
        </div>
      }
    >
      <ParentPortalWorkspace
        parentName={`${user.firstName} ${user.lastName}`.trim()}
        parentEmail={user.email}
      />
    </Suspense>
  );
}
