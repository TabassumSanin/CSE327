"use client";

import Link from "next/link";
import { CalendarCheck, ClipboardCheck, PackageCheck, Radio, Users } from "lucide-react";
import { DashboardList } from "@/components/dashboard/dashboard-list";
import { useSession } from "@/components/providers/session-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge } from "@/components/ui/badge";
import { buttonStyles } from "@/components/ui/button";
import { DonutChart } from "@/components/ui/charts";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Avatar } from "@/components/ui/table";
import type { AdminOverview } from "@/lib/api";
import { categoryShares } from "@/lib/api/admin";
import { categoryLabel, quantityText } from "@/lib/api/listings";
import { donationStatus } from "@/lib/api/submissions";
import { useApiData } from "@/lib/use-api-data";
import { formatDateTime } from "@/lib/utils";

const ROLES: Record<string, string> = { donor: "Donor", recipient: "Recipient", admin: "Administrator" };

/** The administrator's dashboard, counted by the database (GET /api/v1/admin/overview). */
export function LiveAdminDashboard() {
  const { state } = useSession();
  const { data, error, reload } = useApiData<AdminOverview>("/admin/overview");
  const name = state.status === "signed-in" ? state.user.full_name : "";

  return (
    <>
      <PageHeader
        title={name ? `Welcome back, ${name}` : "Welcome back"}
        description="Users, donations and reservations on the platform."
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Link href="/admin/food-reviews" className={buttonStyles()}>
              <ClipboardCheck className="h-4 w-4" aria-hidden /> Review food
            </Link>
          </>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading dashboard…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Total users" value={data.users} icon={Users} />
            <StatCard label="Waiting for review" value={data.pending_reviews} icon={ClipboardCheck} tone="amber" />
            <StatCard label="Active reservations" value={data.active_reservations} icon={CalendarCheck} tone="blue" />
            <StatCard label="Completed collections" value={data.completed_collections} icon={PackageCheck} />
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_1fr]">
            <DashboardList
              title="Latest donations"
              description="The newest food sent by donors"
              viewAllHref="/admin/food-reviews"
              viewAllLabel="Food reviews"
              emptyText="No donations yet."
              rows={data.recent_donations.map((row) => ({
                id: row.id,
                title: row.title || "Untitled",
                detail: `${row.donor_name} · ${categoryLabel(row.category)} · ${quantityText(row.quantity_total, row.quantity_unit)}`,
                href: "/admin/food-reviews",
                status: donationStatus(row),
              }))}
            />
            <SectionCard title="Food categories" description="Share of all donations">
              {data.categories.length ? (
                <DonutChart data={categoryShares(data.categories)} centerValue={String(data.donations)} centerLabel="donations" />
              ) : (
                <p className="py-10 text-center text-small text-muted">No donations yet.</p>
              )}
            </SectionCard>
          </div>
          <div className="mt-4">
            <SectionCard title="Newest users" description="The latest accounts on the platform" bodyClassName="p-0 md:p-0">
              <ul className="divide-y divide-line">
                {data.recent_users.map((user) => (
                  <li key={user.id} className="flex items-center gap-3 p-4">
                    <Avatar name={user.full_name} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-label font-semibold text-ink">{user.full_name}</p>
                      <p className="truncate text-caption text-muted">Joined {formatDateTime(user.created_at)}</p>
                    </div>
                    <Badge>{ROLES[user.role] ?? user.role}</Badge>
                  </li>
                ))}
              </ul>
            </SectionCard>
          </div>
        </>
      )}
    </>
  );
}
