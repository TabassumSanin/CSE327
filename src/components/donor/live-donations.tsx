"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Clock, HeartHandshake, PackageCheck, Plus, Radio, SearchX, XCircle } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { api, ApiError, type ListingSummary } from "@/lib/api";
import { NOT_GIVEN, categoryLabel, quantityText } from "@/lib/api/listings";
import { donationStatus } from "@/lib/api/submissions";
import { formatDateTime } from "@/lib/utils";

/** The signed-in donor's own listings (GET /api/v1/listings, own rows only). */
export function LiveDonations() {
  const [rows, setRows] = useState<ListingSummary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<ListingSummary[]>("/listings", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setError(null);
        setRows(Array.isArray(data) ? data.filter((row) => row.is_own) : []);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  const items = useMemo(() => (rows ?? []).map((row) => ({ row, status: donationStatus(row) })), [rows]);
  const count = (badge: string) => items.filter((item) => item.status.badge === badge).length;

  return (
    <>
      <PageHeader
        title="My Donations"
        description="Food you have shared, and where each listing stands."
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Link href="/donor/add-donation" className={buttonStyles()}>
              <Plus className="h-4 w-4" aria-hidden /> Add donation
            </Link>
          </>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {rows === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading donations…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total" value={items.length} icon={HeartHandshake} />
            <StatCard label="Waiting for review" value={count("pending-review")} icon={Clock} tone="amber" />
            <StatCard label="Available" value={count("available")} icon={PackageCheck} />
            <StatCard label="Rejected" value={count("rejected")} icon={XCircle} />
          </div>
          {items.length ? (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {items.map(({ row, status }) => (
                <li key={row.id} className="card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="break-words text-label font-semibold text-ink">{row.title || "Untitled"}</h2>
                      <p className="text-caption text-muted">{categoryLabel(row.category)}</p>
                    </div>
                    <StatusBadge status={status.badge} label={status.label} />
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-caption">
                    <div>
                      <dt className="text-muted">Quantity</dt>
                      <dd className="font-medium text-ink">
                        {quantityText(row.quantity_total, row.quantity_unit)}
                        {status.badge === "available" ? ` (${quantityText(row.available_quantity, null)} available)` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted">Pickup ends</dt>
                      <dd className="font-medium text-ink">{row.pickup_end ? formatDateTime(row.pickup_end) : NOT_GIVEN}</dd>
                    </div>
                  </dl>
                  {row.rejection_reason ? (
                    <p className="mt-3 break-words rounded-xl bg-risk-review-bg p-3 text-caption text-ink">
                      <span className="font-semibold">Reason:</span> {row.rejection_reason}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={SearchX}
                title="You have not added any donations yet"
                description="Food you submit appears here with its review status."
                action={<Link href="/donor/add-donation" className={buttonStyles()}>Add your first donation</Link>}
              />
            </div>
          )}
        </>
      )}
    </>
  );
}
