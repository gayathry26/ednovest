import React from 'react';
import { getCurrentUser } from '@/lib/auth';
import { redirect } from 'next/navigation';
import { canAccessModule } from '@/lib/permissions';
import { NotificationEngineClient } from '@/components/notifications/NotificationEngineClient';

export default async function NotificationsEnginePage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  if (!canAccessModule(user.role, 'NOTIFICATIONS_ENGINE')) redirect('/dashboard');

  return <NotificationEngineClient />;
}
