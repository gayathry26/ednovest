'use client';

import React from 'react';
import { useRbac } from './RbacProvider';
import { AccessDenied } from './AccessDenied';

interface ProtectedRouteProps {
  permission: string | string[];
  mode?: 'any' | 'all';
  title?: string;
  message?: string;
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  permission,
  mode = 'any',
  title,
  message,
  children,
}) => {
  const { can, rbac } = useRbac();
  if (!rbac || !can(permission, mode)) {
    return (
      <AccessDenied
        title={title}
        message={message}
        requiredPermission={permission}
        currentRole={rbac?.roleLabels?.join(', ') || rbac?.primaryRole}
      />
    );
  }
  return <>{children}</>;
};
