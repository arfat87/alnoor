'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { usePathname, useRouter } from 'next/navigation';
import type { Permission, SafeStaffUser } from '@/types/domain';

interface AdminContextValue {
  staff: SafeStaffUser | null;
  permissions: Permission[];
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  setSession: (staff: SafeStaffUser, permissions: Permission[]) => void;
  logout: () => Promise<void>;
  can: (perm: Permission | readonly Permission[]) => boolean;
}

const AdminContext = createContext<AdminContextValue | undefined>(undefined);

export function AdminProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [staff, setStaff] = useState<SafeStaffUser | null>(null);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [loading, setLoading] = useState<boolean>(pathname !== '/admin/login');
  const [error, setError] = useState<string | null>(null);

  const staffRef = useRef<SafeStaffUser | null>(null);
  const checkedRef = useRef<boolean>(false);
  const pathnameRef = useRef<string>(pathname);
  pathnameRef.current = pathname;

  const isLoginRoute = pathname === '/admin/login';

  const refresh = useCallback(async () => {
    const onLogin = pathnameRef.current === '/admin/login';
    if (!staffRef.current && !onLogin) {
      setLoading(true);
    }
    setError(null);
    try {
      const res = await fetch('/api/admin/auth/me', { cache: 'no-store' });
      checkedRef.current = true;
      if (res.status === 401) {
        staffRef.current = null;
        setStaff(null);
        setPermissions([]);
        if (!onLogin) {
          const next = pathnameRef.current
            ? `?next=${encodeURIComponent(pathnameRef.current)}`
            : '';
          router.replace(`/admin/login${next}`);
        }
        return;
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'Failed to verify admin session');
        return;
      }
      const data = await res.json();
      staffRef.current = data.staff;
      setStaff(data.staff);
      setPermissions(data.permissions || []);
    } catch {
      setError('Network error while checking admin session');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (isLoginRoute) {
      setLoading(false);
      return;
    }
    // Only fetch /api/admin/auth/me if we haven't loaded staff yet.
    // Subsequent navigations inside /admin/* are instant with zero auth waterfall.
    if (!staffRef.current && !checkedRef.current) {
      void refresh();
    } else if (!staffRef.current && checkedRef.current) {
      const next = pathname ? `?next=${encodeURIComponent(pathname)}` : '';
      router.replace(`/admin/login${next}`);
    }
  }, [isLoginRoute, pathname, refresh, router]);

  const setSession = useCallback((nextStaff: SafeStaffUser, nextPerms: Permission[]) => {
    staffRef.current = nextStaff;
    checkedRef.current = true;
    setStaff(nextStaff);
    setPermissions(nextPerms);
    setError(null);
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/admin/auth/logout', { method: 'POST' });
    } finally {
      staffRef.current = null;
      checkedRef.current = true;
      setStaff(null);
      setPermissions([]);
      router.replace('/admin/login');
    }
  }, [router]);

  const can = useCallback(
    (perm: Permission | readonly Permission[]) => {
      if (Array.isArray(perm)) {
        return perm.some((p) => permissions.includes(p));
      }
      return permissions.includes(perm as Permission);
    },
    [permissions]
  );

  return (
    <AdminContext.Provider
      value={{ staff, permissions, loading, error, refresh, setSession, logout, can }}
    >
      {children}
    </AdminContext.Provider>
  );
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) {
    throw new Error('useAdmin must be used inside AdminProvider');
  }
  return ctx;
}
