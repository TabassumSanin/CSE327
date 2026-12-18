"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Clock, Package, PackageCheck, Radio, SearchX, Truck } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { PickupPanel } from "@/components/recipient/pickup-panel";
import { useApp } from "@/components/providers/app-provider";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { Tabs } from "@/components/ui/tabs";
import { api, ApiError, type ClaimSummary } from "@/lib/api";
import {
  CLAIM_TABS,
  HOLD_MINUTES,
  MAX_REASON_LENGTH,
  claimTab,
  deadlineText,
  groupClaims,
  validateReason,
  type ClaimTab,
} from "@/lib/api/claims";
import { quantityText } from "@/lib/api/listings";
import { useCountdown } from "@/lib/use-countdown";
import { formatDateTime } from "@/lib/utils";

/** Wait a moment after a countdown ends, so the server's clock has passed the deadline too. */
const EXPIRY_RELOAD_DELAY_MS = 1500;

export const RECIPIENT_STATUS: Record<string, { badge: string; label: string }> = {
  provisional: { badge: "provisional", label: "Needs confirmation" },
  reserved: { badge: "confirmed", label: "Confirmed" },
  on_the_way: { badge: "in-progress", label: "On the way" },
  awaiting_confirmation: { badge: "awaiting", label: "Awaiting confirmation" },
  completed: { badge: "completed", label: "Completed" },
  cancelled: { badge: "cancelled", label: "Cancelled" },
  expired: { badge: "expired", label: "Expired" },
};

function asApiError(caught: unknown): ApiError {
  return caught instanceof ApiError ? caught : new ApiError("bad_response");
}

/** The reservation changed on the server, so the list on screen is out of date. */
function isStale(error: ApiError): boolean {
  return error.kind === "conflict" || error.kind === "not_found";
}

/**
 * The signed-in recipient's own reservations (GET /api/v1/claims).
 *
 * The list reloads after each action, when the window regains focus, and once
 * when a hold's countdown ends. There is no polling.
 */
export function LiveReservations() {
  const { notify } = useApp();
  const [claims, setClaims] = useState<ClaimSummary[] | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [tab, setTab] = useState<ClaimTab>("pending");
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<ClaimSummary | null>(null);
  const inFlight = useRef(false);
  const endedHolds = useRef(new Set<string>());
  const expiryTimers = useRef(new Set<ReturnType<typeof setTimeout>>());

  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<ClaimSummary[]>("/claims", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadError(null);
        setClaims(Array.isArray(data) ? data : []);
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

  useEffect(() => {
    const timers = expiryTimers.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const onHoldEnded = useCallback(
    (claimId: string) => {
      if (endedHolds.current.has(claimId)) return;
      endedHolds.current.add(claimId);
      const timer = setTimeout(() => {
        expiryTimers.current.delete(timer);
        reload();
      }, EXPIRY_RELOAD_DELAY_MS);
      expiryTimers.current.add(timer);
    },
    [reload]
  );

  const groups = useMemo(() => groupClaims(claims ?? []), [claims]);
  const visible = groups[tab];

  const confirm = async (claim: ClaimSummary) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setConfirmingId(claim.id);
    setActionError(null);
    try {
      await api.post<ClaimSummary>(`/claims/${claim.id}/confirm`);
      notify("Reservation confirmed.");
      setTab("confirmed");
      reload();
    } catch (caught) {
      const error = asApiError(caught);
      setActionError(error);
      if (isStale(error)) reload();
    } finally {
      inFlight.current = false;
      setConfirmingId(null);
    }
  };

  return (
    <>
      <PageHeader
        title="My Reservations"
        description={`New reservations are held for ${HOLD_MINUTES} minutes. Confirm one to keep it.`}
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Link href="/recipient/available-food" className={buttonStyles()}>
              <Package className="h-4 w-4" aria-hidden /> Find more food
            </Link>
          </>
        }
      />

      {loadError ? <ApiErrorNotice error={loadError} onRetry={reload} /> : null}
      {actionError ? <ApiErrorNotice error={actionError} /> : null}

      {claims === null ? (
        loadError ? null : (
          <p role="status" className="mt-5 text-small text-muted">Loading reservations…</p>
        )
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Needs confirmation" value={groups.pending.length} icon={Clock} tone="amber" hint="Confirm before the hold ends" />
            <StatCard label="Confirmed" value={groups.confirmed.length} icon={CalendarCheck} />
            <StatCard label="In progress" value={groups.progress.length} icon={Truck} tone="blue" />
            <StatCard label="Closed" value={groups.closed.length} icon={PackageCheck} />
          </div>

          <div className="card mt-4 p-3 md:p-4">
            <Tabs
              options={CLAIM_TABS.map((item) => ({ ...item, count: groups[item.value].length }))}
              value={tab}
              onChange={(value) => setTab(value as ClaimTab)}
            />
          </div>

          {visible.length ? (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {visible.map((claim) => (
                <li key={claim.id}>
                  <ReservationCard
                    claim={claim}
                    confirming={confirmingId === claim.id}
                    busy={confirmingId !== null}
                    onConfirm={() => confirm(claim)}
                    onCancel={() => { setActionError(null); setCancelling(claim); }}
                    onHoldEnded={onHoldEnded}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={SearchX}
                title="No reservations here"
                description="Reservations you make from Available Food appear on this page."
                action={<Link href="/recipient/available-food" className={buttonStyles()}>Browse food</Link>}
              />
            </div>
          )}
        </>
      )}

      {cancelling ? (
        <CancelDialog
          key={cancelling.id}
          claim={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={() => {
            setCancelling(null);
            notify("Reservation cancelled. The food was released.");
            setTab("closed");
            reload();
          }}
          onStale={(error) => {
            setCancelling(null);
            setActionError(error);
            reload();
          }}
        />
      ) : null}
    </>
  );
}

function ReservationCard({
  claim,
  confirming,
  busy,
  onConfirm,
  onCancel,
  onHoldEnded,
}: {
  claim: ClaimSummary;
  confirming: boolean;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onHoldEnded: (claimId: string) => void;
}) {
  const status = RECIPIENT_STATUS[claim.status] ?? { badge: claim.status, label: claim.status };
  const tab = claimTab(claim.status);
  const deadline = deadlineText(claim);

  return (
    <article className="card flex h-full flex-col p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-label font-semibold text-ink">{claim.listing_title || "Listing no longer shown"}</h2>
          <p className="text-caption text-muted">{claim.recipient_organisation_name || "Organisation not given"}</p>
        </div>
        <StatusBadge status={status.badge} label={status.label} />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-caption">
        <div>
          <dt className="text-muted">Quantity</dt>
          <dd className="font-medium text-ink">{quantityText(claim.quantity_reserved, claim.quantity_unit)}</dd>
        </div>
        <div>
          <dt className="text-muted">Reserved</dt>
          <dd className="font-medium text-ink">{formatDateTime(claim.reserved_at)}</dd>
        </div>
      </dl>
      {claim.status === "provisional" ? <HoldCountdown claim={claim} onEnded={onHoldEnded} /> : null}
      {deadline ? <p className="mt-2 text-caption text-muted">{deadline}</p> : null}
      {claim.status === "reserved" ? <PickupPanel claim={claim} /> : null}
      {claim.collected_at ? <p className="mt-2 text-caption text-muted">Collected {formatDateTime(claim.collected_at)}</p> : null}
      {tab === "pending" || tab === "confirmed" ? (
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {tab === "pending" ? (
            <Button size="sm" onClick={onConfirm} loading={confirming} disabled={busy}>Confirm</Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={onCancel} disabled={busy}>Cancel</Button>
        </div>
      ) : null}
    </article>
  );
}

function HoldCountdown({ claim, onEnded }: { claim: ClaimSummary; onEnded: (claimId: string) => void }) {
  const remaining = useCountdown(claim.expires_at);
  const ended = remaining === null;

  useEffect(() => {
    if (ended) onEnded(claim.id);
  }, [ended, claim.id, onEnded]);

  return (
    <p className="mt-3 flex items-center gap-1.5 text-small font-semibold text-risk-soon">
      <Clock className="h-4 w-4" aria-hidden />
      {ended ? "The hold time has ended" : <span role="timer">{remaining.replace(/^00:/, "")} left to confirm</span>}
    </p>
  );
}

function CancelDialog({
  claim,
  onClose,
  onCancelled,
  onStale,
}: {
  claim: ClaimSummary;
  onClose: () => void;
  onCancelled: () => void;
  onStale: (error: ApiError) => void;
}) {
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    setFailure(null);
    const check = validateReason(reason);
    if (!check.ok) {
      setReasonError(check.message);
      return;
    }
    inFlight.current = true;
    setSending(true);
    try {
      await api.post<ClaimSummary>(`/claims/${claim.id}/cancel`, { reason: check.value });
      onCancelled();
    } catch (caught) {
      const error = asApiError(caught);
      if (isStale(error)) {
        onStale(error);
        return;
      }
      setFailure(error);
      setSending(false);
      inFlight.current = false;
    }
  };

  // Stay open while the request is running, so its result is not missed.
  const close = () => {
    if (!inFlight.current) onClose();
  };

  return (
    <Modal
      open
      onClose={close}
      title="Cancel this reservation?"
      description={`${claim.listing_title || "This food"} · ${quantityText(claim.quantity_reserved, claim.quantity_unit)}. The food is released for others.`}
    >
      <form onSubmit={submit} noValidate>
        <Field label="Reason" htmlFor="cancel-reason" required hint={`Up to ${MAX_REASON_LENGTH} characters`} error={reasonError}>
          <Textarea
            id="cancel-reason"
            value={reason}
            maxLength={MAX_REASON_LENGTH}
            onChange={(event) => { setReason(event.target.value); setReasonError(""); }}
          />
        </Field>
        {failure ? <ApiErrorNotice error={failure} /> : null}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={close} disabled={sending}>Keep reservation</Button>
          <Button type="submit" variant="danger" loading={sending}>{sending ? "Cancelling…" : "Cancel reservation"}</Button>
        </div>
      </form>
    </Modal>
  );
}
