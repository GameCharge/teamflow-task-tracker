import React, { createContext, useContext, useState, useCallback } from 'react';
import type { AuthUser, StoredSession } from '../types';

interface AuthContextValue {
  token: string | null;
  user: AuthUser | null;
  sessions: StoredSession[];
  isAddingTeam: boolean;
  login: (token: string, user: AuthUser) => void;
  switchTeam: (teamId: string) => void;
  startAddTeam: () => void;
  cancelAddTeam: () => void;
  logout: (teamId?: string) => void;
}

const TOKEN_KEY = 'onewaytasks_token';
const USER_KEY = 'onewaytasks_user';
const SESSIONS_KEY = 'onewaytasks_sessions';

const AuthContext = createContext<AuthContextValue | null>(null);

function loadStoredSessions(): StoredSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredSession[];
      if (Array.isArray(parsed)) return parsed;
    }
    // Migrate legacy single session
    const legacyToken = localStorage.getItem(TOKEN_KEY);
    const legacyUserRaw = localStorage.getItem(USER_KEY);
    if (legacyToken && legacyUserRaw) {
      const legacyUser = JSON.parse(legacyUserRaw) as AuthUser;
      const migrated = [{ token: legacyToken, user: legacyUser }];
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch {
    // ignore storage parse errors
  }
  return [];
}

function loadActiveSession(sessions: StoredSession[]): StoredSession | null {
  const activeToken = localStorage.getItem(TOKEN_KEY);
  if (activeToken) {
    const found = sessions.find((s) => s.token === activeToken);
    if (found) return found;
  }
  return sessions[0] ?? null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [sessions, setSessions] = useState<StoredSession[]>(() => loadStoredSessions());
  const [activeSession, setActiveSession] = useState<StoredSession | null>(() =>
    loadActiveSession(loadStoredSessions())
  );
  const [isAddingTeam, setIsAddingTeam] = useState(false);

  const persistActive = (session: StoredSession | null) => {
    if (session) {
      localStorage.setItem(TOKEN_KEY, session.token);
      localStorage.setItem(USER_KEY, JSON.stringify(session.user));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    }
    setActiveSession(session);
  };

  const login = useCallback((nextToken: string, nextUser: AuthUser) => {
    const nextSession: StoredSession = { token: nextToken, user: nextUser };
    setSessions((prev) => {
      const filtered = prev.filter((s) => s.user.teamId !== nextUser.teamId);
      const updated = [nextSession, ...filtered];
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(updated));
      return updated;
    });
    persistActive(nextSession);
    setIsAddingTeam(false);
  }, []);

  const switchTeam = useCallback(
    (teamId: string) => {
      const target = sessions.find((s) => s.user.teamId === teamId);
      if (target) {
        persistActive(target);
        setIsAddingTeam(false);
      }
    },
    [sessions]
  );

  const startAddTeam = useCallback(() => {
    setIsAddingTeam(true);
  }, []);

  const cancelAddTeam = useCallback(() => {
    setIsAddingTeam(false);
  }, []);

  const logout = useCallback(
    (targetTeamId?: string) => {
      const removeId = targetTeamId ?? activeSession?.user.teamId;
      // Clear unlocked task tokens
      Object.keys(sessionStorage).forEach((key) => {
        if (key.startsWith('onewaytasks_unlock_')) {
          sessionStorage.removeItem(key);
        }
      });

      if (!removeId) {
        localStorage.removeItem(SESSIONS_KEY);
        setSessions([]);
        persistActive(null);
        setIsAddingTeam(false);
        return;
      }

      setSessions((prev) => {
        const remaining = prev.filter((s) => s.user.teamId !== removeId);
        localStorage.setItem(SESSIONS_KEY, JSON.stringify(remaining));
        if (activeSession?.user.teamId === removeId) {
          persistActive(remaining[0] ?? null);
        }
        return remaining;
      });
      setIsAddingTeam(false);
    },
    [activeSession]
  );

  return (
    <AuthContext.Provider
      value={{
        token: activeSession?.token ?? null,
        user: activeSession?.user ?? null,
        sessions,
        isAddingTeam,
        login,
        switchTeam,
        startAddTeam,
        cancelAddTeam,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
