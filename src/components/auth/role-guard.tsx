"use client";

/**
 * Keeps people on the screens for their own role.
 *
 * This is convenience, not security: real data comes only from /api/v1, where
 * the backend verifies the token and the database's row-level security decides
 * what each person may read. A visitor who bypasses this guard sees no real data.
 *
 * - Signed out: go to /login, remembering the page they wanted.
 * - Signed in with another role: go to their own dashboard.
 * - Sign-in not configured in this build: show the old demo, clearly labelled.
 */

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AlertCircle, Info, Loader2 } from "lucide-react";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS, useSession } from "@/components/providers/session-provider";
import { dashboardFor } from "@/lib/safe-redirect";
import type { AppRole } from "@/lib/api/types";

function FullPageMessage({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-page px-4">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white p-6 text-center shadow-soft">{children}</div>
    </div>
  );
}

function Checking() {
  return (
    <FullPageMessage>
      <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" aria-hidden />
      <p className="mt-3 text-small text-muted" role="status">
        Checking your sign-in…
      </p>
    </FullPageMessage>
  );
}

export function GuardedDashboardShell({
  role,
  color,
  demoUser,
  children,
}: {
  role: AppRole;
  color: string;
  /** Shown only when sign-in is not configured, as before this change. */
  demoUser: { name: string; subtitle: string };
  children: React.ReactNode;
}) {
  const { state, signOut, retry } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  const wrongRole = state.status === "signed-in" && state.user.role !== role;

  useEffect(() => {
    if (state.status === "signed-out") {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    } else if (state.status === "needs-profile") {
      router.replace(`/complete-profile?next=${encodeURIComponent(pathname)}`);
    } else if (state.status === "signed-in" && state.user.role !== role) {
      router.replace(dashboardFor(state.user.role));
    }
  }, [state, role, router, pathname]);

  if (state.status === "unconfigured") {
    return (
      <DashboardShell role={role} user={{ ...demoUser, color }}>
        <p className="mb-4 flex items-center gap-2 rounded-xl border border-line bg-cream px-3 py-2 text-caption text-muted">
          <Info className="h-4 w-4 shrink-0" aria-hidden />
          Demo mode: sign-in is not configured, so this screen shows sample data.
        </p>
        {children}
      </DashboardShell>
    );
  }

  if (state.status === "error") {
    return (
      <FullPageMessage>
        <AlertCircle className="mx-auto h-6 w-6 text-risk-review" aria-hidden />
        <p className="mt-3 text-small text-ink" role="alert">
          {state.message}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={retry}>
            Try again
          </Button>
          <Button
            onClick={async () => {
              await signOut();
              router.replace("/login");
            }}
          >
            Sign out
          </Button>
        </div>
        <Link href="/" className="mt-4 inline-block text-caption text-primary hover:underline">
          Back to the home page
        </Link>
      </FullPageMessage>
    );
  }

  if (state.status !== "signed-in" || wrongRole) return <Checking />;

  return (
    <DashboardShell role={role} user={{ name: state.user.full_name, subtitle: ROLE_LABELS[state.user.role], color }}>
      {children}
    </DashboardShell>
  );
}
