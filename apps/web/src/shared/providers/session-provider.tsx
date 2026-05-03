"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { getSession } from "@/features/auth/api/auth.api";
import { useSessionStore } from "@/shared/store/session.store";

type SessionProviderProps = {
  children: ReactNode;
};

export function SessionProvider({ children }: SessionProviderProps) {
  const setLoading = useSessionStore((state) => state.setLoading);
  const setSession = useSessionStore((state) => state.setSession);
  const clearSession = useSessionStore((state) => state.clearSession);

  const sessionQuery = useQuery({
    queryKey: ["session"],
    queryFn: getSession,
    retry: false
  });

  useEffect(() => {
    if (sessionQuery.isLoading) {
      setLoading();
      return;
    }

    if (sessionQuery.data) {
      setSession(sessionQuery.data);
      return;
    }

    clearSession();
  }, [clearSession, sessionQuery.data, sessionQuery.isLoading, setLoading, setSession]);

  return children;
}
