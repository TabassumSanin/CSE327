"use client";

import { useState } from "react";
import { CalendarCheck, CheckCircle2, Clock, PackageCheck, Radio, SearchX } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import { StatCard } from "@/components/ui/stat-card";
import { TableWrap, Td, Th, Tr } from "@/components/ui/table";
import type { AdminClaim } from "@/lib/api";
import { ADMIN_CLAIM_STATUSES, adminClaimStatus, filterAdminClaims } from "@/lib/api/admin";
import { quantityText } from "@/lib/api/listings";
import { useApiData } from "@/lib/use-api-data";
import { formatDateTime } from "@/lib/utils";

const PER_PAGE = 8;

/** Read-only list of reservations for administrators (GET /api/v1/admin/claims). */
export function LiveAdminReservations() {
  const { data, error, reload } = useApiData<AdminClaim[]>("/admin/claims");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);

  const claims = data ?? [];
  const filtered = filterAdminClaims(claims, search, status);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const count = (value: string) => claims.filter((claim) => claim.status === value).length;

  return (
    <>
      <PageHeader
        title="Monitor Reservations"
        description="The newest reservations on the platform. This page is read-only."
        actions={
          <Badge tone="green">
            <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
          </Badge>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading reservations…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Reservations" value={claims.length} icon={CalendarCheck} />
            <StatCard label="Waiting for confirmation" value={count("provisional")} icon={Clock} tone="amber" />
            <StatCard label="Confirmed" value={count("reserved")} icon={CheckCircle2} tone="blue" />
            <StatCard label="Completed" value={count("completed")} icon={PackageCheck} />
          </div>
          <div className="card mt-4 grid gap-2 p-3 md:grid-cols-[1fr_auto] md:p-4">
            <SearchField
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
              placeholder="Search food, donor or recipient..."
              ariaLabel="Search reservations"
            />
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="md:w-56"
              aria-label="Filter by reservation status"
            >
              <option value="all">All statuses</option>
              {ADMIN_CLAIM_STATUSES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </Select>
          </div>
          {rows.length === 0 ? (
            <div className="mt-4">
              <EmptyState icon={SearchX} title="No reservations found" description="Try another status or search word." />
            </div>
          ) : (
            <>
              <div className="mt-4 hidden lg:block">
                <TableWrap>
                  <thead>
                    <tr>
                      <Th>Food</Th>
                      <Th>Donor</Th>
                      <Th>Recipient</Th>
                      <Th>Quantity</Th>
                      <Th>Reserved</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((claim) => {
                      const view = adminClaimStatus(claim.status);
                      return (
                        <Tr key={claim.id}>
                          <Td className="font-medium">{claim.listing_title || "Untitled"}</Td>
                          <Td>{claim.donor_name}</Td>
                          <Td>
                            <p>{claim.recipient_name}</p>
                            <p className="text-caption text-muted">{claim.recipient_organisation_name}</p>
                          </Td>
                          <Td>{quantityText(claim.quantity_reserved, claim.quantity_unit)}</Td>
                          <Td className="text-caption text-muted">{formatDateTime(claim.reserved_at)}</Td>
                          <Td>
                            <StatusBadge status={view.badge} label={view.label} />
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </TableWrap>
              </div>
              <ul className="mt-4 grid gap-3 md:grid-cols-2 lg:hidden">
                {rows.map((claim) => {
                  const view = adminClaimStatus(claim.status);
                  return (
                    <li key={claim.id} className="card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 break-words text-label font-semibold text-ink">{claim.listing_title || "Untitled"}</p>
                        <StatusBadge status={view.badge} label={view.label} />
                      </div>
                      <p className="mt-2 text-caption text-muted">
                        {claim.donor_name} → {claim.recipient_organisation_name || claim.recipient_name}
                      </p>
                      <p className="mt-1 text-caption text-muted">
                        {quantityText(claim.quantity_reserved, claim.quantity_unit)} · {formatDateTime(claim.reserved_at)}
                      </p>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-3">
                <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} label="reservations" />
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
