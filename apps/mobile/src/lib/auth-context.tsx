import type { AuthUserDto, LoginRequest, RegisterRequest } from '@hueso/shared';
import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiClientError, authApi, setOnSessionExpiredHandler } from './api-client';
import { clearTokens, loadTokens, saveTokens } from './storage';

interface AuthContextValue {
  user: AuthUserDto | null;
  isHydrating: boolean;
  bootstrapError: string | null;
  retryBootstrap: () => Promise<void>;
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
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleForcedExpiry = useCallback(() => {
    setUser(null);
    setBootstrapError(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setOnSessionExpiredHandler(handleForcedExpiry);
    return () => setOnSessionExpiredHandler(null);
  }, [handleForcedExpiry]);

  const bootstrapSession = useCallback(async () => {
    if (mountedRef.current) {
      setIsHydrating(true);
      setBootstrapError(null);
    }

    try {
      const tokens = await loadTokens();
      if (!tokens) {
        return;
      }
      const me = await authApi.me();
      if (mountedRef.current) {
        setUser(me);
        setBootstrapError(null);
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        await clearTokens();
        if (mountedRef.current) {
          setUser(null);
          setBootstrapError(null);
        }
        return;
      }

      if (mountedRef.current) {
        setBootstrapError(
          err instanceof ApiClientError
            ? err.message
            : 'No pudimos conectar con el servidor de Hueso. Verifica tu red e intenta de nuevo.',
        );
      }
    } finally {
      if (mountedRef.current) {
        setIsHydrating(false);
      }
    }
  }, []);

  useEffect(() => {
    void bootstrapSession();
  }, [bootstrapSession]);

  const signIn = useCallback(async (input: LoginRequest) => {
    const session = await authApi.login(input);
    await saveTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    setBootstrapError(null);
    setUser(session.user);
  }, []);

  const signUp = useCallback(async (input: RegisterRequest) => {
    const session = await authApi.register(input);
    await saveTokens({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
    });
    setBootstrapError(null);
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
      setBootstrapError(null);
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
        bootstrapError,
        retryBootstrap: bootstrapSession,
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
