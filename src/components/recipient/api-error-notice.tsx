"use client";

import { usePathname, useRouter } from "next/navigation";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSession } from "@/components/providers/session-provider";
import type { ApiError } from "@/lib/api";

/** An API failure, with "Sign in again" when the session ended and otherwise an optional retry. */
export function ApiErrorNotice({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut } = useSession();

  return (
    <div role="alert" className="card mt-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2 text-small text-ink">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
        {error.message}
      </p>
      {error.kind === "signed_out" ? (
        <Button
          onClick={async () => {
            await signOut();
            router.replace(`/login?next=${encodeURIComponent(pathname)}`);
          }}
        >
          Sign in again
        </Button>
      ) : onRetry ? (
        <Button variant="outline" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}
