"use client";

/**
 * Who is signed in, according to Supabase Auth and the backend.
 *
 * Supabase says whether there is a session; the backend's GET /api/v1/me says
 * who the person is and which role they have. The role is never taken from
 * the browser (AUTH-01, A7-D3).
 *
 * When NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is not
 * set, the state is "unconfigured" and the app keeps working as the old demo.
 */

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { getSupabase } from "@/lib/supabase";
import { api, ApiError, type MeResponse } from "@/lib/api";
import { isAppRole, type AppRole } from "@/lib/api/types";

export interface SignedInUser extends Omit<MeResponse, "role"> {
  role: AppRole;
}

export type SessionState =
  | { status: "loading" }
  | { status: "unconfigured" }
  | { status: "signed-out" }
  | { status: "needs-profile"; next?: string }
  | { status: "signed-in"; user: SignedInUser }
  | { status: "error"; message: string };

export type SignInResult = { ok: true } | { ok: false; message: string };

interface SessionContextValue {
  state: SessionState;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  signOut: () => Promise<void>;
  retry: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);

const PROFILE_FORBIDDEN =
  "Your account is not set up or not active yet. Please contact an administrator.";
const PROFILE_NOT_SET_UP = "Your account is not set up yet. Please contact an administrator.";
const UNKNOWN_ROLE = "Your account has a role this app does not recognise. Please contact an administrator.";
const WRONG_CREDENTIALS = "Email or password is incorrect.";
const SIGN_IN_UNREACHABLE = "The sign-in service could not be reached. Check your connection and try again.";
const TOO_MANY_ATTEMPTS = "Too many sign-in attempts. Please wait a few minutes and try again.";

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: "loading" });
  // The user whose profile is loaded or loading, so token refreshes do not refetch it.
  const loadedUserId = useRef<string | null>(null);
  // Ignore answers to requests that a newer sign-in or sign-out has replaced.
  const requestSeq = useRef(0);

  const loadProfile = useCallback(async (session: Session) => {
    const seq = ++requestSeq.current;
    loadedUserId.current = session.user.id;
    setState({ status: "loading" });
    try {
      const me = await api.get<MeResponse>("/me");
      if (seq !== requestSeq.current) return;
      if (!isAppRole(me.role)) {
        setState({ status: "error", message: UNKNOWN_ROLE });
        return;
      }
      setState({ status: "signed-in", user: { ...me, role: me.role } });
    } catch (error) {
      if (seq !== requestSeq.current) return;
      if (error instanceof ApiError && error.kind === "signed_out") {
        // The backend rejected the token: end the local session too.
        loadedUserId.current = null;
        await getSupabase()?.auth.signOut({ scope: "local" });
        setState({ status: "signed-out" });
        return;
      }
      if (error instanceof ApiError && error.kind === "forbidden") {
        const next =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search).get("next") ?? undefined
            : undefined;
        if (error.message === PROFILE_NOT_SET_UP) {
          setState({ status: "needs-profile", next });
          return;
        }
        setState({ status: "error", message: PROFILE_FORBIDDEN });
        return;
      }
      setState({
        status: "error",
        message: error instanceof ApiError ? error.message : "Something went wrong while loading your account.",
      });
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setState({ status: "unconfigured" });
      return;
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase advises against awaiting its own calls inside this callback,
      // so the work is moved to the next task.
      setTimeout(() => {
        if (!session) {
          requestSeq.current++;
          loadedUserId.current = null;
          setState({ status: "signed-out" });
          return;
        }
        const relevant = event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "USER_UPDATED";
        if (relevant && loadedUserId.current !== session.user.id) void loadProfile(session);
      }, 0);
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile]);

  const signIn = useCallback(async (email: string, password: string): Promise<SignInResult> => {
    const supabase = getSupabase();
    if (!supabase) return { ok: false, message: "Sign-in is not configured in this build of the app." };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error) return { ok: true };
    // Do not say whether the email exists or which check failed.
    if (error.status === 429) return { ok: false, message: TOO_MANY_ATTEMPTS };
    if (!error.status || error.name === "AuthRetryableFetchError") return { ok: false, message: SIGN_IN_UNREACHABLE };
    return { ok: false, message: WRONG_CREDENTIALS };
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabase();
    requestSeq.current++;
    loadedUserId.current = null;
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      // If the server could not be told, still forget the session in this browser.
      if (error) await supabase.auth.signOut({ scope: "local" });
      setState({ status: "signed-out" });
    }
  }, []);

  const retry = useCallback(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        loadedUserId.current = null;
        void loadProfile(data.session);
      } else {
        setState({ status: "signed-out" });
      }
    });
  }, [loadProfile]);

  const value = useMemo(() => ({ state, signIn, signOut, retry }), [state, signIn, signOut, retry]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error("useSession must be used inside SessionProvider");
  return context;
}

export const ROLE_LABELS: Record<AppRole, string> = {
  donor: "Donor account",
  recipient: "Recipient account",
  admin: "Administrator",
};
