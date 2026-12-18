"use client";

import Link from "next/link";
import { CalendarCheck, Clock, PackageCheck, Radio, UtensilsCrossed } from "lucide-react";
import { DashboardList } from "@/components/dashboard/dashboard-list";
import { useSession } from "@/components/providers/session-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { JoinOrganisation } from "@/components/recipient/join-organisation";
import { RECIPIENT_STATUS } from "@/components/recipient/live-reservations";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { recipientDashboard } from "@/lib/api/dashboard";
import { quantityText, safeUntilText } from "@/lib/api/listings";
import { useDashboardData } from "@/lib/use-dashboard-data";

/** The signed-in recipient's dashboard, counted from open listings and their own reservations. */
export function LiveRecipientDashboard() {
  const { state } = useSession();
  const { data, error, reload } = useDashboardData();
  const name = state.status === "signed-in" ? state.user.full_name : "";
  const view = data ? recipientDashboard(data.listings, data.claims, data.loadedAt) : null;

  return (
    <>
      <PageHeader
        title={name ? `Hello, ${name}` : "Hello"}
        description="Food you can reserve now, and your own reservations."
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Link href="/recipient/available-food" className={buttonStyles()}>
              <UtensilsCrossed className="h-4 w-4" aria-hidden /> Browse available food
            </Link>
          </>
        }
      />
      <JoinOrganisation />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {view === null || data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading dashboard…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Available food" value={view.available} icon={UtensilsCrossed} />
            <StatCard label="Needs confirmation" value={view.needsConfirmation} icon={Clock} tone="amber" hint="Confirm before the hold ends" />
            <StatCard label="Confirmed" value={view.confirmed} icon={CalendarCheck} tone="blue" />
            <StatCard label="Completed collections" value={view.completed} icon={PackageCheck} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <DashboardList
              title="Collect soon"
              description="Available food with the shortest safe time"
              viewAllHref="/recipient/available-food"
              emptyText="No food is available right now. Check back soon."
              rows={view.soonest.map((row) => ({
                id: row.id,
                title: row.title || "Untitled",
                detail: `${quantityText(row.available_quantity, row.quantity_unit)} · ${safeUntilText(row.safe_until, data.loadedAt)}`,
                href: `/recipient/food/${row.id}`,
              }))}
            />
            <DashboardList
              title="Recent reservations"
              description="Your latest reservations"
              viewAllHref="/recipient/reservations"
              emptyText="You have not reserved any food yet."
              rows={view.recentReservations.map((claim) => ({
                id: claim.id,
                title: claim.listing_title || "Listing no longer shown",
                detail: quantityText(claim.quantity_reserved, claim.quantity_unit),
                href: "/recipient/reservations",
                status: RECIPIENT_STATUS[claim.status] ?? { badge: claim.status, label: claim.status },
              }))}
            />
          </div>
        </>
      )}
    </>
  );
}
