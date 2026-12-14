import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { apiRequest, setAuthToken } from '../services/api';
import { getHapticsEnabled, setHapticsEnabled, triggerHaptic } from '../utils/haptics';
import type { UserProfile } from '../utils/campusMath';

interface ToastMessage {
  id: string;
  title: string;
  tone: 'success' | 'error' | 'info';
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  hapticsEnabled: boolean;
  toggleHaptics: (enabled: boolean) => void;
  refreshUser: () => Promise<void>;
  setUser: (user: UserProfile | null, token?: string | null) => void;
  logout: () => Promise<void>;
  toasts: ToastMessage[];
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [hapticsEnabled, setHapticsState] = useState<boolean>(() => getHapticsEnabled());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((title: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    if (tone === 'success') triggerHaptic('success');
    else if (tone === 'error') triggerHaptic('error');
    else triggerHaptic('light');
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const setUser = useCallback((nextUser: UserProfile | null, token?: string | null) => {
    if (token !== undefined) {
      setAuthToken(token);
    }
    setUserState(nextUser);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const data = await apiRequest<{ success: boolean; user: UserProfile | null }>('/api/auth/session');
      setUserState(data.user ?? null);
    } catch {
      setUserState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUserState(null);
    notify('Signed out of CampusConnect.', 'info');
  }, [notify]);

  const toggleHaptics = useCallback((enabled: boolean) => {
    setHapticsEnabled(enabled);
    setHapticsState(enabled);
    if (enabled) triggerHaptic('medium');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        hapticsEnabled,
        toggleHaptics,
        refreshUser,
        setUser,
        logout,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
