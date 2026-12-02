'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  UserRbacContext,
  hasRbacPermission,
} from '@/lib/rbac-types';

interface RbacContextValue {
  rbac: UserRbacContext | null;
  isLoading: boolean;
  can: (required: string | string[], mode?: 'any' | 'all') => boolean;
  refreshRbac: () => Promise<void>;
}

const RbacContext = createContext<RbacContextValue>({
  rbac: null,
  isLoading: false,
  can: () => false, // Fail-closed default
  refreshRbac: async () => {},
});

export function RbacProvider({
  initialRbac,
  children,
}: {
  initialRbac: UserRbacContext;
  children: React.ReactNode;
}) {
  const [rbac, setRbac] = useState<UserRbacContext | null>(initialRbac);
  const [isLoading, setIsLoading] = useState(false);

  const refreshRbac = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/v1/rbac/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data?.rbac) {
          setRbac(data.rbac);
        }
      } else if (res.status === 401) {
        setRbac(null);
      }
    } catch {
      // Preserve last verified context or remain fail-closed if null
    } finally {
      setIsLoading(false);
    }
  }, []);

  const permSet = useMemo(() => {
    if (!rbac) return new Set<string>();
    const s = new Set<string>(rbac.permissions);
    if (rbac.isSuperAdmin) s.add('*');
    return s;
  }, [rbac]);

  const can = useCallback(
    (required: string | string[], mode: 'any' | 'all' = 'any') => {
      if (!rbac) return false;
      if (rbac.isSuperAdmin) return true;
      return hasRbacPermission(permSet, required, mode);
    },
    [rbac, permSet]
  );

  const value = useMemo(
    () => ({ rbac, isLoading, can, refreshRbac }),
    [rbac, isLoading, can, refreshRbac]
  );

  return <RbacContext.Provider value={value}>{children}</RbacContext.Provider>;
}

export function useRbac(): RbacContextValue {
  return useContext(RbacContext);
}
