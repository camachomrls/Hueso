import type { AuthUserDto, LoginRequest, RegisterRequest } from '@hueso/shared';
import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi, setOnSessionExpiredHandler } from './api-client';
import { clearTokens, loadTokens, saveTokens } from './storage';

interface AuthContextValue {
  user: AuthUserDto | null;
  isHydrating: boolean;
  signIn: (input: LoginRequest) => Promise<void>;
  signUp: (input: RegisterRequest) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [isHydrating, setIsHydrating] = useState(true);

  const handleForcedExpiry = useCallback(() => {
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setOnSessionExpiredHandler(handleForcedExpiry);
    return () => setOnSessionExpiredHandler(null);
  }, [handleForcedExpiry]);

  useEffect(() => {
    let active = true;
    const bootstrapSession = async () => {
      try {
        const tokens = await loadTokens();
        if (!tokens) {
          return;
        }
        const me = await authApi.me();
        if (active) {
          setUser(me);
        }
      } catch {
        await clearTokens();
        if (active) {
          setUser(null);
        }
      } finally {
        if (active) {
          setIsHydrating(false);
        }
      }
    };

    void bootstrapSession();
    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (input: LoginRequest) => {
    const session = await authApi.login(input);
    await saveTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    setUser(session.user);
  }, []);

  const signUp = useCallback(async (input: RegisterRequest) => {
    const session = await authApi.register(input);
    await saveTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    setUser(session.user);
  }, []);

  const signOut = useCallback(async () => {
    try {
      const tokens = await loadTokens();
      if (tokens?.refreshToken) {
        await authApi.logout(tokens.refreshToken);
      }
    } catch {
      // Clear local session even if logout request fails
    } finally {
      await clearTokens();
      setUser(null);
      queryClient.clear();
    }
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    try {
      const me = await authApi.me();
      setUser(me);
    } catch {
      // Keep current state if refresh fails silently
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isHydrating,
        signIn,
        signUp,
        signOut,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
