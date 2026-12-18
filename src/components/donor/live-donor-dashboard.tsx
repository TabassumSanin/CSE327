"use client";

import Link from "next/link";
import { CalendarCheck, ClipboardCheck, HeartHandshake, PackageCheck, Plus, Radio } from "lucide-react";
import { DashboardList } from "@/components/dashboard/dashboard-list";
import { useSession } from "@/components/providers/session-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { donorStatus } from "@/lib/api/collection";
import { donorDashboard } from "@/lib/api/dashboard";
import { categoryLabel, quantityText } from "@/lib/api/listings";
import { donationStatus } from "@/lib/api/submissions";
import { useDashboardData } from "@/lib/use-dashboard-data";

/** The signed-in donor's dashboard, counted from their own listings and reservations. */
export function LiveDonorDashboard() {
  const { state } = useSession();
  const { data, error, reload } = useDashboardData();
  const name = state.status === "signed-in" ? state.user.full_name : "";
  const view = data ? donorDashboard(data.listings, data.claims, data.loadedAt) : null;

  return (
    <>
      <PageHeader
        title={name ? `Welcome back, ${name}` : "Welcome back"}
        description="Your food donations and the reservations on them."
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
      {view === null || data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading dashboard…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Available donations" value={view.available} icon={HeartHandshake} hint={`${view.total} in total`} />
            <StatCard label="Waiting for review" value={view.waitingReview} icon={ClipboardCheck} tone="amber" />
            <StatCard label="Ready for pickup" value={view.readyForPickup} icon={CalendarCheck} tone="blue" />
            <StatCard label="Completed collections" value={view.completed} icon={PackageCheck} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <DashboardList
              title="My donations"
              description="Where your food listings stand"
              viewAllHref="/donor/donations"
              emptyText="You have not added any donations yet."
              rows={view.recentDonations.map((row) => ({
                id: row.id,
                title: row.title || "Untitled",
                detail: `${categoryLabel(row.category)} · ${quantityText(row.quantity_total, row.quantity_unit)}`,
                href: "/donor/donations",
                status: donationStatus(row, data.loadedAt),
              }))}
            />
            <DashboardList
              title="Active reservations"
              description="Recipients collecting your food"
              viewAllHref="/donor/reservations"
              emptyText="No active reservations right now."
              rows={view.activeReservations.map((claim) => ({
                id: claim.id,
                title: claim.listing_title || "Untitled",
                detail: `${claim.recipient_organisation_name || "Organisation not given"} · ${quantityText(claim.quantity_reserved, claim.quantity_unit)}`,
                href: "/donor/reservations",
                status: donorStatus(claim.status),
              }))}
            />
          </div>
        </>
      )}
    </>
  );
}
