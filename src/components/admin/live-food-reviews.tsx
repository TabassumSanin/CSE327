"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Radio, RefreshCw } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { useApp } from "@/components/providers/app-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { api, ApiError, type PendingListing } from "@/lib/api";
import { MAX_REASON_LENGTH } from "@/lib/api/claims";
import { NOT_GIVEN, categoryLabel, quantityText } from "@/lib/api/listings";
import { STORAGE_LABELS } from "@/lib/api/submissions";
import { formatDateTime } from "@/lib/utils";

function asApiError(caught: unknown): ApiError {
  return caught instanceof ApiError ? caught : new ApiError("bad_response");
}

const when = (value: string | null) => (value ? formatDateTime(value) : NOT_GIVEN);

/** Approval is refused by the server once the safe time or pickup window has ended. */
function tooLate(row: PendingListing): boolean {
  return [row.safe_until, row.pickup_end].some((value) => value !== null && new Date(value).getTime() <= Date.now());
}

/** Listings waiting for an administrator (GET /api/v1/admin/listings/pending). */
export function LiveFoodReviews() {
  const { notify } = useApp();
  const [rows, setRows] = useState<PendingListing[] | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PendingListing | null>(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const inFlight = useRef(false);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<PendingListing[]>("/admin/listings/pending", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(null);
        setRows(Array.isArray(data) ? data : []);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setLoadError(asApiError(caught));
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  const decide = async (row: PendingListing, action: "approve" | "reject", text?: string) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusyId(row.id);
    setActionError(null);
    try {
      await api.post(`/admin/listings/${row.id}/${action}`, text === undefined ? undefined : { reason: text });
      notify(action === "approve" ? "Listing approved. Recipients can see it now." : "Listing rejected.");
    } catch (caught) {
      setActionError(asApiError(caught));
    } finally {
      inFlight.current = false;
      setBusyId(null);
      setRejecting(null);
      reload();
    }
  };

  const submitReject = (event: React.FormEvent) => {
    event.preventDefault();
    if (!rejecting) return;
    const text = reason.trim();
    if (!text) {
      setReasonError("Enter a reason for rejecting.");
      return;
    }
    void decide(rejecting, "reject", text);
  };

  return (
    <>
      <PageHeader
        title="Food Reviews"
        description="Check each listing before recipients can see it."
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
      {loadError ? <ApiErrorNotice error={loadError} onRetry={reload} /> : null}
      {actionError ? <ApiErrorNotice error={actionError} /> : null}

      {rows === null ? (
        loadError ? null : <p role="status" className="mt-5 text-small text-muted">Loading listings…</p>
      ) : rows.length === 0 ? (
        <div className="mt-5">
          <EmptyState icon={CheckCircle2} title="Nothing is waiting for review" description="New submissions from donors appear here." />
        </div>
      ) : (
        <>
          <p className="mt-5 text-small text-muted">{rows.length} waiting for review, newest first</p>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {rows.map((row) => {
              const late = tooLate(row);
              const facts: [string, string][] = [
                ["Donor", row.organisation_name ? `${row.donor_name}, ${row.organisation_name}` : row.donor_name],
                ["Quantity", quantityText(row.quantity_total, row.quantity_unit)],
                ["Storage", (row.storage_condition && STORAGE_LABELS[row.storage_condition]) || NOT_GIVEN],
                ["Temperature", row.temperature_c === null ? NOT_GIVEN : `${row.temperature_c} °C`],
                ["Prepared", when(row.prepared_at)],
                ["Safe until", when(row.safe_until)],
                ["Pickup starts", when(row.pickup_start)],
                ["Pickup ends", when(row.pickup_end)],
                ["Allergens", row.allergens.join(", ") || NOT_GIVEN],
                ["Address", row.pickup_address || NOT_GIVEN],
              ];
              return (
                <li key={row.id} className="card flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="break-words text-label font-semibold text-ink">{row.title || "Untitled"}</h2>
                      <p className="text-caption text-muted">{categoryLabel(row.category)} · submitted {when(row.submitted_at)}</p>
                    </div>
                    <StatusBadge status={late ? "expired" : "pending-review"} label={late ? "Too late to approve" : "Waiting"} />
                  </div>
                  <div className="mt-2"><Badge tone="outline">Not AI-checked</Badge></div>
                  {row.description ? <p className="mt-2 break-words text-small text-muted">{row.description}</p> : null}
                  <dl className="mt-3 grid grid-cols-2 gap-2 text-caption">
                    {facts.map(([label, value]) => (
                      <div key={label} className="min-w-0">
                        <dt className="text-muted">{label}</dt>
                        <dd className="break-words font-medium text-ink">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="mt-auto flex flex-wrap gap-2 pt-3">
                    <Button size="sm" onClick={() => decide(row, "approve")} loading={busyId === row.id && !rejecting} disabled={busyId !== null || late}>
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busyId !== null}
                      onClick={() => { setReason(""); setReasonError(""); setActionError(null); setRejecting(row); }}
                    >
                      Reject
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {rejecting ? (
        <Modal
          open
          onClose={() => { if (!inFlight.current) setRejecting(null); }}
          title="Reject this listing?"
          description={`${rejecting.title || "This listing"}. The donor will see your reason.`}
        >
          <form onSubmit={submitReject} noValidate>
            <Field label="Reason" htmlFor="reject-reason" required error={reasonError} hint={`Up to ${MAX_REASON_LENGTH} characters`}>
              <Textarea
                id="reject-reason"
                value={reason}
                maxLength={MAX_REASON_LENGTH}
                onChange={(event) => { setReason(event.target.value); setReasonError(""); }}
              />
            </Field>
            <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setRejecting(null)} disabled={busyId !== null}>Keep waiting</Button>
              <Button type="submit" variant="danger" loading={busyId !== null}>Reject listing</Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
