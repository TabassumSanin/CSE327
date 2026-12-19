"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Leaf,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { useApp } from "@/components/providers/app-provider";
import { useSession } from "@/components/providers/session-provider";
import { authErrorMessage } from "@/lib/auth";
import { isSafeRelativePath, postSignInPath } from "@/lib/safe-redirect";
import { getSupabase } from "@/lib/supabase";

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { notify, t } = useApp();
  const { state, signIn, signOut } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  // The backend's OAuth callback is a top-level navigation, so it cannot
  // render an error itself. It redirects here with a coarse `?error=<slug>`.
  const authError = authErrorMessage(params.get("error"));

  // Once Supabase has a session and the backend has said who this is, go to
  // the page they asked for (if it is inside their own area) or their dashboard.
  // The role comes from GET /api/v1/me, never from this form.
  const signedInRole = state.status === "signed-in" ? state.user.role : null;
  useEffect(() => {
    if (signedInRole) router.replace(postSignInPath(signedInRole, params.get("next")));
  }, [signedInRole, router, params]);

  useEffect(() => {
    if (state.status === "needs-profile") {
      const next = params.get("next") ?? state.next;
      const query = next && isSafeRelativePath(next) ? `?next=${encodeURIComponent(next)}` : "";
      router.replace(`/complete-profile${query}`);
    }
  }, [state, router, params]);

  useEffect(() => {
    if (state.status !== "loading") {
      setSubmitting(false);
      setGoogleSubmitting(false);
    }
  }, [state.status]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Enter a valid email address.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;
    setSubmitting(true);
    const result = await signIn(email.trim(), password);
    if (!result.ok) {
      setSubmitting(false);
      setFormError(result.message);
      return;
    }
    setPassword("");
    notify("Signed in.");
  };

  const handleGoogleSignIn = async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setFormError("Sign-in is not configured in this build of the app.");
      return;
    }
    setFormError(null);
    setGoogleSubmitting(true);
    const next = params.get("next");
    const callback = new URL("/auth/callback", window.location.origin);
    if (next && isSafeRelativePath(next)) callback.searchParams.set("next", next);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString() },
    });
    if (error) {
      setGoogleSubmitting(false);
      setFormError("Google sign-in could not be started. Please try again.");
    }
  };

  return (
    <div className="grid min-h-[calc(100vh-64px)] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-primary p-10 lg:flex lg:flex-col lg:justify-between">
        <div className="leaf-grid absolute inset-0 opacity-[0.1]" aria-hidden />
        <div className="relative">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-caption font-medium text-[#DDF3E4]">
            <Sparkles className="h-3.5 w-3.5" /> Reduce food waste, share hope
          </span>
          <h1 className="mt-6 max-w-md text-[40px] font-bold leading-[1.15] text-white">
            Welcome back to the food exchange.
          </h1>
          <p className="mt-3 max-w-md text-small text-[#CFE5D8]">
            Sign in to manage donations, review food safety, track reservations, and confirm
            collections — all from one shared platform.
          </p>

          <div className="mt-8 max-w-md space-y-3">
            {[
              { icon: ShieldCheck, text: "Verified food safety review workflow" },
              { icon: Sparkles, text: "AI-assisted recipient matching" },
              { icon: Leaf, text: "Measurable redistribution impact" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.text} className="flex items-center gap-2.5 text-small text-[#E7F2EB]">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10">
                    <Icon className="h-4 w-4" />
                  </span>
                  {item.text}
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
          <p className="text-small italic text-[#E7F2EB]">
            “Before this platform, coordinating surplus food took dozens of phone calls. Now we see
            verified donations and confirmed collections in one place.”
          </p>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-primary">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <p className="text-caption font-semibold text-white">Nusrat Jahan</p>
              <p className="text-[11px] text-[#CFE5D8]">Green Harvest Kitchen</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-center px-4 py-8 md:px-8">
        <div className="w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <span className="inline-flex items-center gap-2 rounded-full bg-lightgreen px-3 py-1 text-caption font-medium text-primary">
              <Leaf className="h-3.5 w-3.5" /> Smart Food Exchange
            </span>
          </div>
          <h2 className="text-h1 text-ink">{t("login")}</h2>
          <p className="mt-1 text-small text-muted">Sign in with your account email and password.</p>

          {authError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
              <p className="text-caption text-risk-review">{authError}</p>
            </div>
          ) : null}

          <div className="mt-5">
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              loading={googleSubmitting}
              disabled={state.status === "unconfigured" || submitting}
              onClick={() => void handleGoogleSignIn()}
            >
              Continue with Google
            </Button>
            <div className="my-4 flex items-center gap-3 text-caption text-muted">
              <span className="h-px flex-1 bg-line" aria-hidden />
              <span>or</span>
              <span className="h-px flex-1 bg-line" aria-hidden />
            </div>
          </div>

          {state.status === "unconfigured" ? (
            <div role="status" className="mt-4 rounded-xl border border-line bg-cream p-3 text-caption text-muted">
              Sign-in is not configured in this build. You can still look around the demo:{" "}
              <Link href="/donor/dashboard" className="font-semibold text-primary hover:underline">donor</Link>,{" "}
              <Link href="/recipient/dashboard" className="font-semibold text-primary hover:underline">recipient</Link> or{" "}
              <Link href="/admin/dashboard" className="font-semibold text-primary hover:underline">administrator</Link>.
            </div>
          ) : null}

          {state.status === "error" ? (
            <div role="alert" className="mt-4 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3">
              <p className="text-caption text-risk-review">{state.message}</p>
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-2 text-caption font-semibold text-primary hover:underline"
              >
                Sign out and use another account
              </button>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="mt-5">
            <div className="space-y-4">
              {formError ? (
                <div role="alert" className="flex items-start gap-2 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
                  <p className="text-caption text-risk-review">{formError}</p>
                </div>
              ) : null}
              <Field label={t("email")} htmlFor="email" required error={errors.email}>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setErrors((prev) => ({ ...prev, email: "" }));
                  }}
                  placeholder="you@example.com"
                />
              </Field>
              <Field label={t("password")} htmlFor="password" required error={errors.password}>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setErrors((prev) => ({ ...prev, password: "" }));
                    }}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-primary"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-caption text-muted">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="h-4 w-4 rounded border-line text-primary accent-[#245C45]"
                  />
                  Remember me
                </label>
                {state.status === "unconfigured" ? (
                  <button
                    type="button"
                    onClick={() => notify("Password reset link sent to your email (demo).", "info")}
                    className="text-caption font-semibold text-primary hover:underline"
                  >
                    Forgot password?
                  </button>
                ) : null}
              </div>

              <Button
                type="submit"
                className="w-full"
                loading={submitting}
                disabled={state.status === "unconfigured"}
              >
                Sign in
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>


          <p className="mt-5 text-center text-small text-muted">
            New to Smart Food Exchange?{" "}
            <Link href="/register" className="font-semibold text-primary hover:underline">
              Create an account
            </Link>
          </p>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-caption text-muted">
            <UserCheck className="h-3.5 w-3.5" /> Recipient accounts require administrator approval.
          </p>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  // `useSearchParams` needs a Suspense boundary or the route cannot be
  // prerendered. Same shape as the register page.
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16">
          <div className="h-8 w-40 animate-pulse rounded-lg bg-[#E8EEEA]" />
          <div className="mt-6 h-96 animate-pulse rounded-2xl bg-[#E8EEEA]" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
