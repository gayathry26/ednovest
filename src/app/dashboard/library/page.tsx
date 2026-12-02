import React from 'react';
import { prisma } from '@/lib/db';
import { getCurrentUser } from '@/lib/auth';
import { hasRbacPermission, resolveUserRbacContext } from '@/lib/rbac';
import { AccessDenied } from '@/components/rbac/AccessDenied';
import { redirect } from 'next/navigation';
import { LibraryClient } from './LibraryClient';

export default async function LibraryPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  const rbac = await resolveUserRbacContext(user);
  if (!rbac.isSuperAdmin && !hasRbacPermission(rbac.permissions, 'library.view')) {
    return (
      <AccessDenied
        title="Library Management Restricted"
        message="Book catalog and circulation records require Library permission."
        requiredPermission="library.view"
        currentRole={rbac.roleLabels.join(', ')}
      />
    );
  }

  const [booksData, issuesData, studentsData] = await Promise.all([
    prisma.libraryBook.findMany({ orderBy: { title: 'asc' } }),
    prisma.bookIssueRecord.findMany({
      include: {
        book: true,
        student: { include: { user: true } },
      },
      orderBy: { issueDate: 'desc' },
    }),
    prisma.studentProfile.findMany({
      where: { isArchived: false },
      include: { user: true },
      orderBy: { admissionNumber: 'asc' },
    }),
  ]);

  return <LibraryClient books={booksData} issues={issuesData} students={studentsData} userRole={user.role} />;
}
