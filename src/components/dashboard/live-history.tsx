"use client";

import { useMemo, useState } from "react";
import { Clock, History, PackageCheck, Radio, SearchX, XCircle } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { HISTORY_FILTERS, filterHistory, finishedClaims, type HistoryFilter } from "@/lib/api/history";
import { quantityText } from "@/lib/api/listings";
import { useClaims } from "@/lib/use-claims";
import { formatDateTime } from "@/lib/utils";

const LABELS: Record<string, string> = { completed: "Completed", cancelled: "Cancelled", expired: "Expired" };

/** Finished reservations: on the donor's own food, or the recipient's own. */
export function LiveHistory({ side }: { side: "donor" | "recipient" }) {
  const { claims, error, reload } = useClaims();
  const [filter, setFilter] = useState<HistoryFilter>("all");
  const finished = useMemo(() => finishedClaims(claims ?? [], side), [claims, side]);
  const visible = filterHistory(finished, filter);
  const count = (value: HistoryFilter) => filterHistory(finished, value).length;

  return (
    <>
      <PageHeader
        title={side === "donor" ? "Donation History" : "Collection History"}
        description={
          side === "donor"
            ? "Finished reservations on your food: completed, cancelled and expired."
            : "Your finished reservations: completed, cancelled and expired."
        }
        actions={
          <Badge tone="green">
            <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
          </Badge>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {claims === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading history…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Finished" value={finished.length} icon={History} />
            <StatCard label="Completed" value={count("completed")} icon={PackageCheck} />
            <StatCard label="Cancelled" value={count("cancelled")} icon={XCircle} />
            <StatCard label="Expired" value={count("expired")} icon={Clock} tone="amber" />
          </div>
          <div className="card mt-4 p-3 md:p-4">
            <Tabs
              options={HISTORY_FILTERS.map((item) => ({ ...item, count: count(item.value) }))}
              value={filter}
              onChange={(value) => setFilter(value as HistoryFilter)}
            />
          </div>
          {visible.length ? (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {visible.map((claim) => (
                <li key={claim.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="break-words text-label font-semibold text-ink">{claim.listing_title || "Listing no longer shown"}</h2>
                      <p className="text-caption text-muted">{claim.recipient_organisation_name || "Organisation not given"}</p>
                    </div>
                    <StatusBadge status={claim.status} label={LABELS[claim.status] ?? claim.status} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-caption">
                    <div>
                      <dt className="text-muted">Quantity</dt>
                      <dd className="font-medium text-ink">{quantityText(claim.quantity_reserved, claim.quantity_unit)}</dd>
                    </div>
                    <div>
                      <dt className="text-muted">{claim.collected_at ? "Collected" : "Reserved"}</dt>
                      <dd className="font-medium text-ink">{formatDateTime(claim.collected_at ?? claim.reserved_at)}</dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={SearchX}
                title="Nothing here yet"
                description="Reservations appear here once they are completed, cancelled or expired."
              />
            </div>
          )}
        </>
      )}
    </>
  );
}
