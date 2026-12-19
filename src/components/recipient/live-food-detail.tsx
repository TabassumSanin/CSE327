"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Package, Radio, UtensilsCrossed } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { useApp } from "@/components/providers/app-provider";
import { useSession } from "@/components/providers/session-provider";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button, buttonStyles } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { InfoRow } from "@/components/ui/table";
import { api, ApiError, type ClaimSummary, type ListingSummary } from "@/lib/api";
import { HOLD_MINUTES, eligibleOrganisations, isUuid, validateQuantity } from "@/lib/api/claims";
import { NOT_GIVEN, browsableListings, categoryLabel, quantityText, safeUntilText } from "@/lib/api/listings";
import { formatDateTime } from "@/lib/utils";

/**
 * One live listing (GET /api/v1/listings/{id}) with the reserve form.
 *
 * The pickup address and the donor's identity are not shown because the API
 * does not provide them.
 */
export function LiveFoodDetail({ listingId }: { listingId: string }) {
  const validId = isUuid(listingId);
  const [listing, setListing] = useState<ListingSummary | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    setError(null);
    api
      .get<ListingSummary>(`/listings/${listingId}`, { signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadedAt(Date.now());
        setListing(data);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        setError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      });
    return () => controller.abort();
  }, [listingId, validId, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);

  if (!validId || error?.kind === "not_found") {
    return (
      <EmptyState
        icon={Package}
        title="This food is no longer available"
        description="The listing may be fully reserved, past its safe time, or withdrawn. Browse other food that is open now."
        action={<Link href="/recipient/available-food" className={buttonStyles()}>Browse available food</Link>}
      />
    );
  }

  if (!listing) {
    return error ? (
      <ApiErrorNotice error={error} onRetry={reload} />
    ) : (
      <p role="status" className="text-small text-muted">Loading listing…</p>
    );
  }

  const title = listing.title || "Untitled listing";
  const when = (value: string | null) => (value ? formatDateTime(value) : NOT_GIVEN);

  return (
    <>
      <Breadcrumbs items={[{ label: "Available Food", href: "/recipient/available-food" }, { label: title }]} />
      <PageHeader
        className="mt-2"
        title={title}
        description={categoryLabel(listing.category)}
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Link href="/recipient/available-food" className={buttonStyles("outline")}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back to food
            </Link>
          </>
        }
      />

      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <SectionCard title="About this food">
          <p className="whitespace-pre-line text-small leading-relaxed text-muted">{listing.description || NOT_GIVEN}</p>
          <dl className="mt-4">
            <InfoRow label="Category" value={categoryLabel(listing.category)} />
            <InfoRow label="Available" value={quantityText(listing.available_quantity, listing.quantity_unit)} />
            <InfoRow label="Total listed" value={quantityText(listing.quantity_total, listing.quantity_unit)} />
            <InfoRow label="Allergens" value={listing.allergens.length ? listing.allergens.join(", ") : "None declared"} />
            <InfoRow
              label="Safe until"
              value={listing.safe_until ? `${formatDateTime(listing.safe_until)} (${safeUntilText(listing.safe_until, loadedAt)})` : NOT_GIVEN}
            />
            <InfoRow label="Food check" value="Not AI-checked. An administrator approved it." />
            <InfoRow label="Pickup from" value={when(listing.pickup_start)} />
            <InfoRow label="Pickup until" value={when(listing.pickup_end)} />
          </dl>
        </SectionCard>

        <aside className="lg:h-fit">
          <SectionCard title="Reserve this food" description={`Food is held for ${HOLD_MINUTES} minutes until you confirm`}>
            <ReserveForm listing={listing} now={loadedAt} onStale={reload} />
          </SectionCard>
        </aside>
      </div>
    </>
  );
}

function ReserveForm({ listing, now, onStale }: { listing: ListingSummary; now: number; onStale: () => void }) {
  const router = useRouter();
  const { notify } = useApp();
  const { state } = useSession();
  const [organisationId, setOrganisationId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [quantityError, setQuantityError] = useState("");
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [sending, setSending] = useState(false);
  // Blocks a second submit before React has re-rendered the disabled button.
  const inFlight = useRef(false);

  const organisations = state.status === "signed-in" ? eligibleOrganisations(state.user.memberships) : [];
  // The choice lives in React state only; the backend checks it on every request.
  const selected = organisations.length === 1 ? organisations[0] : organisations.find((item) => item.id === organisationId);
  const open = browsableListings([listing], now).length === 1;
  const available = quantityText(listing.available_quantity, listing.quantity_unit);

  const reserve = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current || !selected) return;
    setFailure(null);
    const check = validateQuantity(quantity, listing.available_quantity);
    if (!check.ok) {
      setQuantityError(check.message);
      return;
    }
    inFlight.current = true;
    setSending(true);
    try {
      await api.post<ClaimSummary>(
        "/claims",
        { listing_id: listing.id, quantity: check.value },
        { organisationId: selected.id }
      );
      notify(`Held for ${HOLD_MINUTES} minutes — confirm to keep it.`);
      router.push("/recipient/reservations");
    } catch (caught) {
      const error = caught instanceof ApiError ? caught : new ApiError("bad_response");
      setFailure(error);
      setSending(false);
      inFlight.current = false;
      // The listing changed since it was loaded, so show the current numbers.
      if (error.kind === "conflict" || error.kind === "invalid" || error.kind === "not_found") onStale();
    }
  };

  const failureNotice = failure ? <ApiErrorNotice error={failure} /> : null;

  if (!open) {
    return (
      <>
        <p className="text-small text-muted">
          This listing is not open for new reservations.{" "}
          <Link href="/recipient/reservations" className="font-medium text-primary hover:underline">See My Reservations</Link>
        </p>
        {failureNotice}
      </>
    );
  }

  if (!organisations.length) {
    return (
      <p className="text-small text-muted">
        Reserving needs an active membership of a verified organisation. Individual reservations are not available yet.
      </p>
    );
  }

  return (
    <form onSubmit={reserve} noValidate className="space-y-3">
      {organisations.length === 1 ? (
        <div>
          <p className="text-caption text-muted">Reserving for</p>
          <p className="text-label font-semibold text-ink">{organisations[0].name}</p>
        </div>
      ) : (
        <Field label="Reserving for" htmlFor="reserve-organisation" required>
          <Select id="reserve-organisation" value={organisationId} onChange={(event) => setOrganisationId(event.target.value)}>
            <option value="">Choose an organisation</option>
            {organisations.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </Select>
        </Field>
      )}
      <Field label="Quantity" htmlFor="reserve-quantity" required hint={`Max ${available}`} error={quantityError}>
        <Input
          id="reserve-quantity"
          inputMode="decimal"
          autoComplete="off"
          value={quantity}
          onChange={(event) => { setQuantity(event.target.value); setQuantityError(""); }}
        />
      </Field>
      <Button type="submit" className="w-full" loading={sending} disabled={!selected}>
        <UtensilsCrossed className="h-4 w-4" aria-hidden /> {sending ? "Reserving…" : "Reserve"}
      </Button>
      {failureNotice}
    </form>
  );
}
