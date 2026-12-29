import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { supabase as defaultClient } from "../lib/supabase";

interface AuthState {
  client: SupabaseClient | null;
  session: Session | null;
  loading: boolean;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({
  children,
  client = defaultClient,
}: {
  children: ReactNode;
  client?: SupabaseClient | null;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(client !== null);
  const queries = useQueryClient();
  const userId = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!client) return;
    // Fires once with the stored session, then on every change.
    const { data } = client.auth.onAuthStateChange((_event, next) => {
      // Never show one account's cached data to another.
      if (userId.current && userId.current !== next?.user.id) queries.clear();
      userId.current = next?.user.id;
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, [client, queries]);

  return (
    <AuthContext.Provider value={{ client, session, loading }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
