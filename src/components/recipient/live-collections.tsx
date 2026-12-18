"use client";

import Link from "next/link";
import { CalendarCheck, PackageCheck, Radio, SearchX } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { PickupPanel } from "@/components/recipient/pickup-panel";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import type { ClaimSummary } from "@/lib/api";
import { deadlineText } from "@/lib/api/claims";
import { collectionClaims } from "@/lib/api/history";
import { quantityText } from "@/lib/api/listings";
import { useClaims } from "@/lib/use-claims";
import { formatDateTime } from "@/lib/utils";

/** The recipient's confirmed reservations, ready to collect, and the collections already done. */
export function LiveCollections() {
  const { claims, error, reload } = useClaims();
  const { ready, completed } = collectionClaims(claims ?? []);

  return (
    <>
      <PageHeader
        title="Collections"
        description="Confirmed food to pick up, with the address and your pickup code."
        actions={
          <Badge tone="green">
            <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
          </Badge>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {claims === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading collections…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <StatCard label="Ready to collect" value={ready.length} icon={CalendarCheck} tone="amber" />
            <StatCard label="Completed" value={completed.length} icon={PackageCheck} />
          </div>
          <h2 className="mt-6 text-h3 text-ink">Ready to collect</h2>
          {ready.length ? (
            <ul className="mt-3 grid gap-3 lg:grid-cols-2">
              {ready.map((claim) => <CollectionCard key={claim.id} claim={claim} />)}
            </ul>
          ) : (
            <div className="mt-3">
              <EmptyState
                icon={SearchX}
                title="Nothing to collect right now"
                description="Food appears here after you confirm a reservation."
                action={<Link href="/recipient/reservations" className={buttonStyles()}>My reservations</Link>}
              />
            </div>
          )}
          {completed.length ? (
            <>
              <h2 className="mt-6 text-h3 text-ink">Completed</h2>
              <ul className="mt-3 grid gap-3 lg:grid-cols-2">
                {completed.map((claim) => <CollectionCard key={claim.id} claim={claim} />)}
              </ul>
            </>
          ) : null}
        </>
      )}
    </>
  );
}

function CollectionCard({ claim }: { claim: ClaimSummary }) {
  const ready = claim.status === "reserved";
  const when = claim.collected_at ? `Collected ${formatDateTime(claim.collected_at)}` : deadlineText(claim);
  return (
    <li className="card p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="break-words text-label font-semibold text-ink">{claim.listing_title || "Listing no longer shown"}</h3>
          <p className="text-caption text-muted">{quantityText(claim.quantity_reserved, claim.quantity_unit)}</p>
        </div>
        <StatusBadge status={ready ? "confirmed" : "completed"} label={ready ? "Ready to collect" : "Completed"} />
      </div>
      {when ? <p className="mt-2 text-caption text-muted">{when}</p> : null}
      {ready ? <PickupPanel claim={claim} /> : null}
    </li>
  );
}
