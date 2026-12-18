"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { getSupabase } from "@/lib/supabase";
import { isSafeRelativePath } from "@/lib/safe-redirect";

function AuthCallbackClient() {
  const router = useRouter();
  const params = useSearchParams();
  const [message, setMessage] = useState("Completing sign-in...");

  useEffect(() => {
    const code = params.get("code");
    const oauthError = params.get("error");
    const next = params.get("next");
    const safeNext = isSafeRelativePath(next) ? next : null;
    const loginError = () => {
      const url = new URL("/login", window.location.origin);
      url.searchParams.set("error", "sign_in_failed");
      router.replace(url.pathname + url.search);
    };

    if (oauthError || !code) {
      loginError();
      return;
    }

    const supabase = getSupabase();
    if (!supabase) {
      loginError();
      return;
    }

    void (async () => {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) {
        loginError();
        return;
      }
      const destination = new URL("/complete-profile", window.location.origin);
      if (safeNext) destination.searchParams.set("next", safeNext);
      router.replace(destination.pathname + destination.search);
    })().catch(() => {
      setMessage("Google sign-in could not be completed.");
      loginError();
    });
  }, [params, router]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md items-center justify-center px-4 py-16">
      <p className="text-small text-muted" role="status" aria-live="polite">{message}</p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense fallback={<div className="mx-auto flex min-h-[50vh] max-w-md items-center justify-center px-4 py-16"><p className="text-small text-muted">Completing sign-in...</p></div>}>
      <AuthCallbackClient />
    </Suspense>
  );
}
