'use client';

import React from 'react';
import { useRbac } from './RbacProvider';

interface AuthorizedActionProps {
  permission: string | string[];
  mode?: 'any' | 'all';
  unauthorizedBehavior?: 'hide' | 'disable';
  disabledTooltip?: string;
  children: React.ReactNode;
}

export const AuthorizedAction: React.FC<AuthorizedActionProps> = ({
  permission,
  mode = 'any',
  unauthorizedBehavior = 'hide',
  disabledTooltip = 'You do not have permission for this action',
  children,
}) => {
  const { can } = useRbac();
  const allowed = can(permission, mode);

  if (allowed) return <>{children}</>;
  if (unauthorizedBehavior === 'hide') return null;

  return (
    <span
      title={disabledTooltip}
      aria-disabled="true"
      className="inline-flex opacity-50 pointer-events-none select-none"
    >
      {children}
    </span>
  );
};
