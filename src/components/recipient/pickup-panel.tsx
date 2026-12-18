"use client";

import { useEffect, useRef, useState } from "react";
import { KeyRound, MapPin } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Button } from "@/components/ui/button";
import { api, ApiError, type ClaimSummary, type PickupCode, type PickupDetails } from "@/lib/api";
import { NOT_GIVEN } from "@/lib/api/listings";
import { formatDateTime } from "@/lib/utils";

function asApiError(caught: unknown): ApiError {
  return caught instanceof ApiError ? caught : new ApiError("bad_response");
}

/**
 * Pickup address and code for the recipient's own confirmed reservation.
 * The code lives only in this component's state: a refresh loses it, and the
 * server cannot show it again (it stores only a hash).
 */
export function PickupPanel({ claim }: { claim: ClaimSummary }) {
  const [details, setDetails] = useState<PickupDetails | null>(null);
  const [detailsError, setDetailsError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [code, setCode] = useState<PickupCode | null>(null);
  const [codeError, setCodeError] = useState<ApiError | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<PickupDetails>(`/claims/${claim.id}/pickup`, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setDetailsError(null);
        setDetails(data);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setDetailsError(asApiError(caught));
      });
    return () => controller.abort();
  }, [claim.id, reloadKey]);

  const getCode = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setCodeError(null);
    try {
      setCode(await api.post<PickupCode>(`/claims/${claim.id}/pickup-code`));
    } catch (caught) {
      setCodeError(asApiError(caught));
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  };

  return (
    <div className="mt-3 rounded-xl border border-line p-3 text-caption">
      <p className="flex items-center gap-1.5 font-semibold text-ink">
        <MapPin className="h-4 w-4" aria-hidden /> Pickup
      </p>
      {detailsError ? <ApiErrorNotice error={detailsError} onRetry={() => setReloadKey((key) => key + 1)} /> : null}
      {details ? (
        <div className="mt-1 space-y-1 text-muted">
          <p className="break-words font-medium text-ink">{details.pickup_address || NOT_GIVEN}</p>
          {details.pickup_instructions ? <p className="break-words">{details.pickup_instructions}</p> : null}
          {details.pickup_start && details.pickup_end ? (
            <p>{formatDateTime(details.pickup_start)} to {formatDateTime(details.pickup_end)}</p>
          ) : null}
        </div>
      ) : detailsError ? null : (
        <p role="status" className="mt-1 text-muted">Loading pickup details…</p>
      )}

      {code ? (
        <div className="mt-3" role="status">
          <p className="text-muted">Your pickup code</p>
          <p className="font-mono text-2xl font-bold tracking-[0.3em] text-ink">{code.code}</p>
          <p className="text-muted">
            Show it to the donor only when you collect the food. It is shown once, so write it down.
          </p>
        </div>
      ) : null}
      {codeError ? <ApiErrorNotice error={codeError} /> : null}
      <Button size="sm" variant={code ? "outline" : "primary"} className="mt-3" onClick={getCode} loading={sending}>
        <KeyRound className="h-4 w-4" aria-hidden /> {code ? "Get a new code" : "Get pickup code"}
      </Button>
      {code ? null : <p className="mt-1 text-muted">A new code replaces any earlier one.</p>}
    </div>
  );
}
