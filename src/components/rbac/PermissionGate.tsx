'use client';

import React from 'react';
import { useRbac } from './RbacProvider';

interface PermissionGateProps {
  permission: string | string[];
  mode?: 'any' | 'all';
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export const PermissionGate: React.FC<PermissionGateProps> = ({
  permission,
  mode = 'any',
  fallback = null,
  children,
}) => {
  const { can } = useRbac();
  if (!can(permission, mode)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
};
