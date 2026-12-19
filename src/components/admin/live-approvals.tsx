"use client";

import { useRef, useState } from "react";
import { CheckCircle2, Radio, RefreshCw } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { useApp } from "@/components/providers/app-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { Avatar } from "@/components/ui/table";
import { api, ApiError, type PendingMembership } from "@/lib/api";
import { useApiData } from "@/lib/use-api-data";
import { formatDateTime } from "@/lib/utils";

/** Recipients asking to join an organisation (GET /api/v1/admin/memberships/pending). */
export function LiveApprovals() {
  const { notify } = useApp();
  const { data, error, reload } = useApiData<PendingMembership[]>("/admin/memberships/pending");
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PendingMembership | null>(null);
  const inFlight = useRef(false);

  const decide = async (row: PendingMembership, action: "approve" | "reject", reason?: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(`${row.id}:${action}`);
    setActionError(null);
    try {
      await api.post(`/admin/memberships/${row.id}/${action}`, reason === undefined ? undefined : { reason });
      notify(action === "approve" ? `${row.full_name} can now reserve food.` : "Request rejected.");
    } catch (caught) {
      setActionError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
    } finally {
      inFlight.current = false;
      setBusy(null);
      setRejecting(null);
      reload();
    }
  };

  return (
    <>
      <PageHeader
        title="Account Approvals"
        description="Recipients asking to join an organisation. They can reserve food once you approve."
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Button variant="outline" onClick={reload}>
              <RefreshCw className="h-4 w-4" aria-hidden /> Refresh
            </Button>
          </>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {actionError ? <ApiErrorNotice error={actionError} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading requests…</p>
      ) : data.length === 0 ? (
        <div className="mt-5">
          <EmptyState icon={CheckCircle2} title="No requests are waiting" description="New recipient requests appear here." />
        </div>
      ) : (
        <ul className="mt-5 grid gap-3 lg:grid-cols-2">
          {data.map((row) => (
            <li key={row.id} className="card p-4">
              <div className="flex items-start gap-3">
                <Avatar name={row.full_name} />
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-label font-semibold text-ink">{row.full_name}</h2>
                  <p className="break-words text-small text-ink">{row.organisation_name}</p>
                  <p className="text-caption text-muted">Asked {formatDateTime(row.requested_at)}</p>
                </div>
                <StatusBadge status="pending" />
              </div>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                <Button size="sm" loading={busy === `${row.id}:approve`} disabled={busy !== null} onClick={() => decide(row, "approve")}>
                  Approve
                </Button>
                <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => { setActionError(null); setRejecting(row); }}>
                  Reject
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {rejecting ? (
        <ReasonDialog
          title="Reject this request?"
          description={`${rejecting.full_name}, ${rejecting.organisation_name}. They will see your reason.`}
          confirmLabel="Reject request"
          busy={busy !== null}
          onClose={() => setRejecting(null)}
          onConfirm={(reason) => void decide(rejecting, "reject", reason)}
        />
      ) : null}
    </>
  );
}
