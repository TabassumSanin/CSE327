"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertCircle, MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { LINK_SENT, isEmail, requestReset } from "@/lib/password-reset";
import { getSupabase } from "@/lib/supabase";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    setFailure(null);
    if (!isEmail(email.trim())) {
      setEmailError("Enter a valid email address.");
      return;
    }
    const supabase = getSupabase();
    if (!supabase) {
      setFailure("Sign-in is not configured in this build of the app.");
      return;
    }
    setSending(true);
    try {
      const result = await requestReset(supabase.auth, email, window.location.origin);
      if (result.ok) setSent(true);
      else setFailure(result.message);
    } catch {
      setFailure("Something went wrong. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 md:py-16">
      <h1 className="text-h1 text-ink">Forgot your password?</h1>
      {sent ? (
        <div role="status" className="mt-5 flex items-start gap-2.5 rounded-xl border border-line bg-lightgreen p-4 text-small text-ink">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
          <p>{LINK_SENT}</p>
        </div>
      ) : (
        <>
          <p className="mt-1 text-small text-muted">Enter your account email. We will send you a link to set a new password.</p>
          <form onSubmit={submit} noValidate className="mt-5 space-y-4">
            {failure ? (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
                <p className="text-caption text-risk-review">{failure}</p>
              </div>
            ) : null}
            <Field label="Email" htmlFor="reset-email" required error={emailError}>
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => {
                  setEmail(event.target.value);
                  setEmailError("");
                }}
                placeholder="you@example.com"
              />
            </Field>
            <Button type="submit" className="w-full" loading={sending}>
              Send the link
            </Button>
          </form>
        </>
      )}
      <p className="mt-5 text-center text-small text-muted">
        <Link href="/login" className="font-semibold text-primary hover:underline">Back to sign in</Link>
      </p>
    </main>
  );
}
