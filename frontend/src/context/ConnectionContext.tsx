import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { planScopeApi } from '../services/planScopeApi';
import type { SandboxStatus } from '../types/planscope';

export type ConnectionPhase = 'connecting' | 'live' | 'sample' | 'unavailable';

interface ConnectionContextValue {
  phase: ConnectionPhase;
  sandboxStatus: SandboxStatus | null;
  errorMessage: string | null;
  retryConnection: () => void;
}

const ConnectionContext = createContext<ConnectionContextValue | null>(null);

export function ConnectionProvider({ children }: { children: React.ReactNode }) {
  const [phase, setPhase] = useState<ConnectionPhase>('connecting');
  const [sandboxStatus, setSandboxStatus] = useState<SandboxStatus | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const checkConnection = useCallback(() => {
    setPhase('connecting');
    setErrorMessage(null);
    planScopeApi
      .getSandboxStatus()
      .then((status) => {
        setSandboxStatus(status);
        if (status.mode === 'mock_fixture') {
          setPhase('sample');
        } else if (status.healthy && status.sandbox_ready) {
          setPhase('live');
        } else {
          setPhase('unavailable');
          setErrorMessage(status.message || 'PostgreSQL sandbox is unavailable.');
        }
      })
      .catch((err) => {
        // Never silently switch to fixtures when a live API call fails
        setSandboxStatus(null);
        setPhase('unavailable');
        setErrorMessage(err instanceof Error ? err.message : 'Unable to reach QueryAtlas API.');
      });
  }, []);

  useEffect(() => {
    const timer = setTimeout(checkConnection, 0);
    return () => clearTimeout(timer);
  }, [checkConnection]);

  return (
    <ConnectionContext.Provider
      value={{
        phase,
        sandboxStatus,
        errorMessage,
        retryConnection: checkConnection,
      }}
    >
      {children}
    </ConnectionContext.Provider>
  );
}

export function useConnection() {
  const ctx = useContext(ConnectionContext);
  if (!ctx) throw new Error('useConnection must be used within ConnectionProvider');
  return ctx;
}
