"use client";

import { useState } from "react";
import { Radio, SearchX } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SearchField } from "@/components/ui/search-field";
import type { AdminDonation } from "@/lib/api";
import { categoryLabel, quantityText } from "@/lib/api/listings";
import { donationStatus } from "@/lib/api/submissions";
import { useApiData } from "@/lib/use-api-data";
import { formatDateTime } from "@/lib/utils";

const PER_PAGE = 12;

/** Every submitted donation, newest first (GET /api/v1/admin/donations). Read-only. */
export function LiveAdminDonations() {
  const { data, error, reload } = useApiData<AdminDonation[]>("/admin/donations");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const text = search.trim().toLowerCase();
  const filtered = (data ?? []).filter((row) => `${row.title ?? ""} ${row.donor_name}`.toLowerCase().includes(text));
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);

  return (
    <>
      <PageHeader
        title="Manage Donations"
        description="The newest donations on the platform. Approve or reject waiting ones in Food Reviews."
        actions={<Badge tone="green"><Radio className="h-3.5 w-3.5" aria-hidden /> Live data</Badge>}
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading donations…</p>
      ) : (
        <>
          <div className="card mt-5 p-3 md:p-4">
            <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="Search food or donor..." ariaLabel="Search donations" />
          </div>
          {rows.length === 0 ? (
            <div className="mt-4"><EmptyState icon={SearchX} title="No donations found" description="Try another search word." /></div>
          ) : (
            <>
              <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {rows.map((row) => {
                  const status = donationStatus(row);
                  return (
                    <li key={row.id} className="card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h2 className="break-words text-label font-semibold text-ink">{row.title || "Untitled"}</h2>
                          <p className="text-caption text-muted">{categoryLabel(row.category)} · {quantityText(row.quantity_total, row.quantity_unit)}</p>
                        </div>
                        <StatusBadge status={status.badge} label={status.label} />
                      </div>
                      <p className="mt-2 break-words text-caption text-ink">By {row.donor_name}</p>
                      <p className="text-caption text-muted">Submitted {formatDateTime(row.submitted_at)}</p>
                    </li>
                  );
                })}
              </ul>
              <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
            </>
          )}
        </>
      )}
    </>
  );
}
