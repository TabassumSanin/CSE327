"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, HeartHandshake } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/providers/session-provider";
import { api, ApiError } from "@/lib/api";
import { postSignInPath } from "@/lib/safe-redirect";

type RoleChoice = "donor" | "recipient";

function CompleteProfileForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { state, retry, signOut } = useSession();
  const [submitting, setSubmitting] = useState<RoleChoice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const next = params.get("next");

  useEffect(() => {
    if (state.status === "signed-out" || state.status === "unconfigured") {
      router.replace("/login");
    }
    if (state.status === "signed-in") {
      router.replace(postSignInPath(state.user.role, next));
    }
  }, [state, router, next]);

  const chooseRole = async (role: RoleChoice) => {
    if (submitting) return;
    setSubmitting(role);
    setError(null);
    try {
      await api.post("/profile", { role });
    } catch (err) {
      if (!(err instanceof ApiError && err.status === 409)) {
        setSubmitting(null);
        setError(
          err instanceof ApiError
            ? err.message
            : "Could not finish setting up your account. Please try again.",
        );
        return;
      }
      // Profile already exists; load the existing account.
    }
    retry();
  };

  if (state.status === "loading") {
    return <p className="text-small text-muted">Loading your account...</p>;
  }

  if (state.status !== "needs-profile") {
    return <p className="text-small text-muted">Redirecting...</p>;
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 md:py-16">
      <p className="text-caption font-semibold uppercase tracking-[0.08em] text-primary">One last step</p>
      <h1 className="mt-2 text-h1 text-ink">Choose your account type</h1>
      <p className="mt-2 max-w-xl text-small text-muted">
        This sets up your Smart Food Exchange profile. You can choose donor or recipient for this account.
      </p>

      {error ? (
        <div role="alert" className="mt-5 rounded-xl border border-risk-review/30 bg-risk-review-bg p-3 text-caption text-risk-review">
          {error}
        </div>
      ) : null}

      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => void chooseRole("donor")}
          className="rounded-2xl border border-line bg-white p-5 text-left shadow-card transition hover:border-primary/30 hover:shadow-soft disabled:opacity-60"
        >
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-lightgreen text-primary">
            <HeartHandshake className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-h3 text-ink">Donor</h2>
          <p className="mt-1 text-small text-muted">List surplus food for verified redistribution.</p>
          <span className="mt-4 inline-flex">
            <Button type="button" loading={submitting === "donor"} disabled={submitting === "recipient"}>
              Continue as donor
            </Button>
          </span>
        </button>

        <button
          type="button"
          disabled={submitting !== null}
          onClick={() => void chooseRole("recipient")}
          className="rounded-2xl border border-line bg-white p-5 text-left shadow-card transition hover:border-primary/30 hover:shadow-soft disabled:opacity-60"
        >
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-cream text-primary">
            <Building2 className="h-5 w-5" />
          </span>
          <h2 className="mt-4 text-h3 text-ink">Recipient</h2>
          <p className="mt-1 text-small text-muted">Reserve available food for your organisation or community.</p>
          <span className="mt-4 inline-flex">
            <Button type="button" variant="secondary" loading={submitting === "recipient"} disabled={submitting === "donor"}>
              Continue as recipient
            </Button>
          </span>
        </button>
      </div>

      <p className="mt-6 text-caption text-muted">
        Signed in with the wrong account?{" "}
        <button type="button" onClick={() => void signOut()} className="font-semibold text-primary hover:underline">
          Sign out
        </button>
      </p>
    </div>
  );
}

export default function CompleteProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-2xl px-4 py-16">
          <div className="h-8 w-48 animate-pulse rounded-lg bg-[#E8EEEA]" />
          <div className="mt-6 h-40 animate-pulse rounded-2xl bg-[#E8EEEA]" />
        </div>
      }
    >
      <CompleteProfileForm />
    </Suspense>
  );
}
