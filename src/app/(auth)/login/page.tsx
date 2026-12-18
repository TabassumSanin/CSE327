"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  HeartHandshake,
  Leaf,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from "lucide-react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { useApp } from "@/components/providers/app-provider";
import { authErrorMessage, googleSignInUrl } from "@/lib/auth";
import { cn } from "@/lib/utils";

const roles = [
  { id: "donor", label: "Donor", icon: HeartHandshake, email: "nusrat@greenharvest.org" },
  { id: "recipient", label: "Recipient", icon: Users, email: "imran@hopekitchen.org" },
  { id: "admin", label: "Administrator", icon: ShieldCheck, email: "admin@smartfoodexchange.org" },
] as const;

/** Google's "G" mark, as the sign-in button guidelines require. */
function GoogleMark() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden focusable="false">
      <path
        fill="#4285F4"
        d="M23.49 12.275c0-.85-.075-1.675-.215-2.475H12v4.69h6.45c-.28 1.5-1.125 2.775-2.395 3.63v3.02h3.875c2.265-2.085 3.56-5.16 3.56-8.865z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.955-1.075 7.94-2.91l-3.875-3.02c-1.075.72-2.45 1.15-4.065 1.15-3.125 0-5.77-2.11-6.715-4.945H1.29v3.105C3.265 21.31 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.285 14.275c-.24-.72-.38-1.49-.38-2.275s.14-1.555.38-2.275V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.995-3.105z"
      />
      <path
        fill="#EA4335"
        d="M12 4.775c1.76 0 3.34.605 4.585 1.795l3.435-3.435C17.95 1.19 15.235 0 12 0 7.31 0 3.265 2.69 1.29 6.62l3.995 3.105c.945-2.835 3.59-4.945 6.715-4.945z"
      />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { notify, t } = useApp();
  const [role, setRole] = useState<(typeof roles)[number]["id"]>("donor");
  const [email, setEmail] = useState("nusrat@greenharvest.org");
  const [password, setPassword] = useState("demo1234");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  // The backend's OAuth callback is a top-level navigation, so it cannot
  // render an error itself. It redirects here with a coarse `?error=<slug>`.
  const authError = authErrorMessage(params.get("error"));

  const selectRole = (next: (typeof roles)[number]) => {
    setRole(next.id);
    setEmail(next.email);
    setPassword("demo1234");
    setErrors({});
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const next: Record<string, string> = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.email = "Enter a valid email address.";
    if (password.length < 6) next.password = "Password must be at least 6 characters.";
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    setSubmitting(true);
    setTimeout(() => {
      notify(`Signed in as ${role === "admin" ? "administrator" : role}.`);
      router.push(`/${role}/dashboard`);
    }, 600);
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
          <p className="mt-1 text-small text-muted">Choose a workspace and sign in to continue.</p>

          {authError ? (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
              <p className="text-caption text-risk-review">{authError}</p>
            </div>
          ) : null}

          {/* A real navigation, not a fetch: the backend answers with a 307 to
              Google and the callback sets its cookie on a redirect. See
              src/lib/auth.ts for why script cannot follow that chain. */}
          <a href={googleSignInUrl()} className={cn(buttonStyles("outline", "md"), "mt-5 w-full")}>
            <GoogleMark />
            Continue with Google
          </a>

          <div className="my-5 flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            <span className="text-caption text-muted">or use the demo form</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Account role">
            {roles.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={role === item.id}
                  onClick={() => selectRole(item)}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-caption font-medium transition",
                    role === item.id
                      ? "border-primary bg-lightgreen text-primary"
                      : "border-line bg-white text-muted hover:border-secondary hover:text-primary"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5">
            <div className="space-y-4">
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
                <button
                  type="button"
                  onClick={() => notify("Password reset link sent to your email (demo).", "info")}
                  className="text-caption font-semibold text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>

              <Button type="submit" className="w-full" loading={submitting}>
                Sign in as {roles.find((item) => item.id === role)?.label}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>

          <div className="mt-4 rounded-xl border border-line bg-white p-3">
            <p className="text-caption font-semibold text-ink">Demo credentials</p>
            <p className="mt-0.5 text-caption text-muted">
              {email} · password: demo1234. Choose a role above to load its demo account.
            </p>
          </div>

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
