"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarCheck, Clock, PackageCheck, Radio, SearchX, XCircle } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { api, ApiError, type ClaimSummary } from "@/lib/api";
import { CODE_LENGTH, cleanCode, donorClaims, donorStatus, validateCode } from "@/lib/api/collection";
import { quantityText } from "@/lib/api/listings";
import { formatDateTime } from "@/lib/utils";

function asApiError(caught: unknown): ApiError {
  return caught instanceof ApiError ? caught : new ApiError("bad_response");
}

/** Reservations on the signed-in donor's own food (GET /api/v1/claims, donor side). */
export function LiveDonorReservations() {
  const { notify } = useApp();
  const [claims, setClaims] = useState<ClaimSummary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [completing, setCompleting] = useState<ClaimSummary | null>(null);
  const reload = useCallback(() => setReloadKey((key) => key + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<ClaimSummary[]>("/claims", { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setError(null);
        setClaims(donorClaims(Array.isArray(data) ? data : []));
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(asApiError(caught));
      });
    return () => controller.abort();
  }, [reloadKey]);

  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);

  const items = useMemo(
    () => (claims ?? []).map((claim) => ({ claim, status: donorStatus(claim.status) })),
    [claims]
  );
  const count = (badge: string) => items.filter((item) => item.status.badge === badge).length;

  return (
    <>
      <PageHeader
        title="Reservations"
        description="Reservations on your food. Enter the recipient's pickup code when you hand it over."
        actions={
          <Badge tone="green">
            <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
          </Badge>
        }
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {claims === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading reservations…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Not confirmed yet" value={count("provisional")} icon={Clock} tone="amber" />
            <StatCard label="Ready for pickup" value={count("confirmed")} icon={CalendarCheck} />
            <StatCard label="Completed" value={count("completed")} icon={PackageCheck} />
            <StatCard label="Cancelled or expired" value={count("cancelled") + count("expired")} icon={XCircle} />
          </div>
          {items.length ? (
            <ul className="mt-4 grid gap-3 lg:grid-cols-2">
              {items.map(({ claim, status }) => (
                <li key={claim.id} className="card flex flex-col p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="break-words text-label font-semibold text-ink">{claim.listing_title || "Untitled"}</h2>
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
                      <dt className="text-muted">{claim.collected_at ? "Collected" : "Reserved"}</dt>
                      <dd className="font-medium text-ink">{formatDateTime(claim.collected_at ?? claim.reserved_at)}</dd>
                    </div>
                  </dl>
                  {claim.status === "reserved" ? (
                    <div className="mt-auto pt-3">
                      <Button size="sm" onClick={() => setCompleting(claim)}>Enter pickup code</Button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={SearchX}
                title="No reservations yet"
                description="When a recipient reserves your food, it appears here."
              />
            </div>
          )}
        </>
      )}
      {completing ? (
        <CompleteDialog
          key={completing.id}
          claim={completing}
          onClose={() => { setCompleting(null); reload(); }}
          onCompleted={() => {
            setCompleting(null);
            notify("Collection completed.");
            reload();
          }}
        />
      ) : null}
    </>
  );
}

function CompleteDialog({
  claim,
  onClose,
  onCompleted,
}: {
  claim: ClaimSummary;
  onClose: () => void;
  onCompleted: () => void;
}) {
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    setFailure(null);
    const problem = validateCode(code);
    setCodeError(problem ?? "");
    if (problem) return;
    inFlight.current = true;
    setSending(true);
    try {
      await api.post<ClaimSummary>(`/claims/${claim.id}/complete`, { code });
      onCompleted();
    } catch (caught) {
      setFailure(asApiError(caught));
      setCode("");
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
      title="Complete this collection"
      description={`${claim.listing_title || "This food"} · ${quantityText(claim.quantity_reserved, claim.quantity_unit)}. Hand over the full quantity, then enter the recipient's code.`}
    >
      <form onSubmit={submit} noValidate>
        <Field label="Pickup code" htmlFor="pickup-code" required hint={`${CODE_LENGTH} digits`} error={codeError}>
          <Input
            id="pickup-code"
            value={code}
            inputMode="numeric"
            autoComplete="off"
            onChange={(event) => { setCode(cleanCode(event.target.value)); setCodeError(""); }}
          />
        </Field>
        {failure ? <ApiErrorNotice error={failure} /> : null}
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={close} disabled={sending}>Not now</Button>
          <Button type="submit" loading={sending}>{sending ? "Checking…" : "Complete collection"}</Button>
        </div>
      </form>
    </Modal>
  );
}
