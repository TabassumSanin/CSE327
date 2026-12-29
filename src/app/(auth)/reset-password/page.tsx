"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import {
  LINK_INVALID,
  MIN_PASSWORD_LENGTH,
  RESET_PATH,
  checkNewPassword,
  openResetLink,
  saveNewPassword,
  type PasswordErrors,
} from "@/lib/password-reset";
import { getSupabase } from "@/lib/supabase";

type Step = { name: "checking" | "form" | "done" } | { name: "invalid"; message: string };

/** Opened from the reset email. The form appears only after the link is accepted. */
export default function ResetPasswordPage() {
  const [step, setStep] = useState<Step>({ name: "checking" });
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<PasswordErrors>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // The code works once, so it must not be sent twice.
  const opened = useRef(false);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    const code = new URLSearchParams(window.location.search).get("code");
    const supabase = getSupabase();
    if (!supabase) {
      setStep({ name: "invalid", message: "Sign-in is not configured in this build of the app." });
      return;
    }
    openResetLink(supabase.auth, code)
      .then((result) => setStep(result.ok ? { name: "form" } : { name: "invalid", message: result.message }))
      .catch(() => setStep({ name: "invalid", message: LINK_INVALID }))
      // Keep the used code out of the address bar and the browser history.
      .finally(() => window.history.replaceState(null, "", RESET_PATH));
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    const found = checkNewPassword(password, confirm);
    setErrors(found);
    if (found.password || found.confirm) return;
    const supabase = getSupabase();
    if (!supabase) return;
    setSaving(true);
    try {
      const result = await saveNewPassword(supabase.auth, password);
      if (result.ok) {
        setPassword("");
        setConfirm("");
        setStep({ name: "done" });
      } else {
        setFailure(result.message);
      }
    } catch {
      setFailure("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 md:py-16">
      <h1 className="text-h1 text-ink">Set a new password</h1>

      {step.name === "checking" ? (
        <p role="status" className="mt-4 text-small text-muted">Checking your link…</p>
      ) : null}

      {step.name === "invalid" ? (
        <>
          <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
            <p className="text-small text-risk-review">{step.message}</p>
          </div>
          <Link href="/forgot-password" className={buttonStyles("primary", "md", "mt-5 w-full")}>Ask for a new link</Link>
        </>
      ) : null}

      {step.name === "form" ? (
        <form onSubmit={submit} noValidate className="mt-5 space-y-4">
          {failure ? (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
              <p className="text-caption text-risk-review">{failure}</p>
            </div>
          ) : null}
          <Field label="New password" htmlFor="new-password" required error={errors.password} hint={`At least ${MIN_PASSWORD_LENGTH} characters`}>
            <Input
              id="new-password"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors({});
              }}
            />
          </Field>
          <Field label="Type it again" htmlFor="confirm-password" required error={errors.confirm}>
            <Input
              id="confirm-password"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => {
                setConfirm(event.target.value);
                setErrors({});
              }}
            />
          </Field>
          <label className="inline-flex items-center gap-2 text-caption text-muted">
            <input
              type="checkbox"
              checked={show}
              onChange={(event) => setShow(event.target.checked)}
              className="h-4 w-4 rounded border-line accent-[#245C45]"
            />
            Show password
          </label>
          <Button type="submit" className="w-full" loading={saving}>Save new password</Button>
        </form>
      ) : null}

      {step.name === "done" ? (
        <>
          <div role="status" className="mt-5 flex items-start gap-2.5 rounded-xl border border-line bg-lightgreen p-4 text-small text-ink">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            <p>Your new password is saved. For safety, you were signed out. Please sign in with the new password.</p>
          </div>
          <Link href="/login" className={buttonStyles("primary", "md", "mt-5 w-full")}>Go to sign in</Link>
        </>
      ) : null}
    </main>
  );
}
