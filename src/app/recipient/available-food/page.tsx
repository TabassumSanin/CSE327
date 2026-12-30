"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarClock,
  CheckCircle2,
  Clock3,
  Filter,
  Layers,
  Leaf,
  PackageCheck,
  Radio,
  SearchX,
  Sparkles,
  TriangleAlert,
  UtensilsCrossed,
} from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { SearchField } from "@/components/ui/search-field";
import { Select, Field, Input } from "@/components/ui/form";
import { Tabs } from "@/components/ui/tabs";
import { Button, buttonStyles } from "@/components/ui/button";
import { FoodCard } from "@/components/ui/food-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Pagination } from "@/components/ui/pagination";
import { Modal } from "@/components/ui/modal";
import { Badge } from "@/components/ui/badge";
import { PhotoPlaceholder } from "@/components/ui/photo-placeholder";
import { useSession } from "@/components/providers/session-provider";
import { api, ApiError, type ListingSummary } from "@/lib/api";
import {
  CATEGORY_LABELS,
  browsableListings,
  categoryLabel,
  hoursLeft,
  quantityText,
  safeUntilText,
  sortListings,
  type ListingSort,
} from "@/lib/api/listings";
import { categoryImageSrc, daysUntil, formatDateTime, getExpiryLabel, isExpired } from "@/lib/utils";
import type { Donation } from "@/types";

const PAGE_SIZE = 6;
const categories = ["Prepared Food", "Packaged Food", "Produce", "Bakery", "Refrigerated", "Frozen"];

/**
 * "Available food" for recipients.
 *
 * With sign-in configured, this screen shows live listings from the backend
 * (GET /api/v1/listings), limited by row-level security to what the signed-in
 * person may see. Each card links to the listing's page, where food is reserved.
 *
 * Without sign-in configured (demo mode), the previous sample-data screen is
 * shown unchanged.
 */
export default function AvailableFoodPage() {
  const { state } = useSession();
  if (state.status === "unconfigured") return <DemoAvailableFood />;
  return <LiveAvailableFood />;
}

const LIVE_PAGE_SIZE = 6;
const liveCategories = Object.keys(CATEGORY_LABELS);

function LiveAvailableFood() {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut } = useSession();
  const [rows, setRows] = useState<ListingSummary[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<ListingSort>("safe_until");
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [page, setPage] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError(null);
    api
      .get<ListingSummary[]>("/listings", { signal: controller.signal })
      .then((data) => {
        setLoadedAt(Date.now());
        setRows(Array.isArray(data) ? data : []);
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === "AbortError") return;
        setError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      });
    return () => controller.abort();
  }, [reloadKey]);

  const available = useMemo(() => (rows ? browsableListings(rows, loadedAt) : []), [rows, loadedAt]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const matching = available.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (expiringOnly) {
        const hours = hoursLeft(item.safe_until, loadedAt);
        if (hours === null || hours >= 48) return false;
      }
      if (term) {
        const haystack = `${item.title ?? ""} ${categoryLabel(item.category)}`.toLowerCase();
        if (!haystack.includes(term)) return false;
      }
      return true;
    });
    return sortListings(matching, sort);
  }, [available, category, expiringOnly, search, sort, loadedAt]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / LIVE_PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * LIVE_PAGE_SIZE, currentPage * LIVE_PAGE_SIZE);

  const expiringSoon = available.filter((item) => {
    const hours = hoursLeft(item.safe_until, loadedAt);
    return hours !== null && hours < 24;
  }).length;
  const categoryCount = new Set(available.map((item) => item.category ?? "")).size;

  const reset = () => {
    setCategory("all");
    setSearch("");
    setSort("safe_until");
    setExpiringOnly(false);
    setPage(1);
  };

  return (
    <>
      <PageHeader
        title="Available Food"
        description="Food listings that are open for collection right now, from the live system."
        actions={
          <Badge tone="green">
            <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
          </Badge>
        }
      />

      {error ? (
        <div role="alert" className="card mt-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-small text-ink">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-risk-review" aria-hidden />
            {error.message}
          </p>
          {error.kind === "signed_out" ? (
            <Button
              onClick={async () => {
                await signOut();
                router.replace(`/login?next=${encodeURIComponent(pathname)}`);
              }}
            >
              Sign in again
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setReloadKey((key) => key + 1)}>
              Try again
            </Button>
          )}
        </div>
      ) : null}

      {!error && rows === null ? (
        <p role="status" className="mt-5 text-small text-muted">
          Loading listings…
        </p>
      ) : null}

      {rows !== null ? (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Available Listings" value={available.length} icon={UtensilsCrossed} />
            <StatCard label="Safe Time Under 24h" value={expiringSoon} icon={CalendarClock} tone="amber" hint="Collect these first" />
            <StatCard label="Food Categories" value={categoryCount} icon={Layers} tone="blue" />
          </div>

          <div className="card mt-4 p-3 md:p-4">
            <div className="space-y-3">
              <Tabs
                options={[
                  { value: "all", label: "All food", count: available.length },
                  ...liveCategories.map((item) => ({
                    value: item,
                    label: categoryLabel(item),
                    count: available.filter((listing) => listing.category === item).length,
                  })),
                ]}
                value={category}
                onChange={(value) => { setCategory(value); setPage(1); }}
              />
              <div className="flex flex-col gap-2 lg:flex-row">
                <SearchField
                  value={search}
                  onChange={(value) => { setSearch(value); setPage(1); }}
                  placeholder="Search by food name or category..."
                  className="flex-1"
                  ariaLabel="Search available food"
                />
                <Select value={sort} onChange={(event) => setSort(event.target.value as ListingSort)} className="lg:w-48" aria-label="Sort available food">
                  <option value="safe_until">Safe time ending soonest</option>
                  <option value="quantity">Most available</option>
                  <option value="title">Name A–Z</option>
                </Select>
                <Button variant="outline" onClick={reset}><Filter className="h-4 w-4" /> Reset</Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-caption text-ink">
                  <input type="checkbox" checked={expiringOnly} onChange={(event) => { setExpiringOnly(event.target.checked); setPage(1); }} className="h-4 w-4 rounded accent-[#245C45]" />
                  Safe time ends within 2 days
                </label>
                <p className="text-caption text-muted">{filtered.length} listing{filtered.length === 1 ? "" : "s"} found</p>
              </div>
            </div>
          </div>

          {visible.length ? (
            <>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((listing) => (
                  <LiveListingCard key={listing.id} listing={listing} now={loadedAt} />
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} label="listings" />
                <p className="flex items-center gap-1.5 text-caption text-muted">
                  <Leaf className="h-3.5 w-3.5 text-secondary" /> Pickup address is shared after a claim is confirmed.
                </p>
              </div>
            </>
          ) : (
            <div className="mt-4">
              <EmptyState
                icon={SearchX}
                title={available.length ? "No listings match these filters" : "No food is available right now"}
                description={available.length ? "Try clearing the filters." : "New listings appear here once donors publish them and they pass review."}
                action={available.length ? <Button variant="outline" onClick={reset}>Clear filters</Button> : undefined}
              />
            </div>
          )}
        </>
      ) : null}
    </>
  );
}

function LiveListingCard({ listing, now }: { listing: ListingSummary; now: number }) {
  const title = listing.title ?? "Untitled listing";
  const hours = hoursLeft(listing.safe_until, now);
  const urgent = hours !== null && hours < 24;
  const pickupWindow =
    listing.pickup_start && listing.pickup_end
      ? `${formatDateTime(listing.pickup_start)} – ${formatDateTime(listing.pickup_end)}`
      : null;

  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-line bg-card">
      <div className="relative">
        <PhotoPlaceholder
          alt={title}
          label={title}
          src={categoryImageSrc(categoryLabel(listing.category))}
          aspect="card"
          framed={false}
          className="rounded-none"
          sizes="(max-width: 768px) 100vw, 33vw"
        />
        <span className="absolute left-3 top-3 rounded-lg border border-line bg-white/95 px-2.5 py-1 text-caption font-medium text-ink">
          {categoryLabel(listing.category)}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-display line-clamp-1 text-h3 text-ink">{title}</h3>
        <div className="mt-1.5"><Badge tone="outline">Not AI-checked</Badge></div>
        {listing.allergens.length ? (
          <p className="mt-1 text-caption text-muted">Allergens: {listing.allergens.join(", ")}</p>
        ) : null}
        <dl className="mt-3 grid grid-cols-2 gap-2 text-caption">
          <div className="rounded-lg bg-page px-2.5 py-2">
            <dt className="flex items-center gap-1 text-muted">
              <PackageCheck className="h-3.5 w-3.5" aria-hidden /> Available
            </dt>
            <dd className="mt-0.5 font-semibold text-ink">{quantityText(listing.available_quantity, listing.quantity_unit)}</dd>
          </div>
          <div className="rounded-lg bg-page px-2.5 py-2">
            <dt className="flex items-center gap-1 text-muted">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden /> Safe for
            </dt>
            <dd className={`mt-0.5 font-semibold ${urgent ? "text-risk-soon" : "text-ink"}`}>{safeUntilText(listing.safe_until, now)}</dd>
          </div>
        </dl>
        {pickupWindow ? (
          <p className="mt-3 flex items-start gap-1.5 text-caption text-muted">
            <Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>Pickup: {pickupWindow}</span>
          </p>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-line pt-3">
          <span className="flex items-center gap-1 text-caption text-muted">
            <CheckCircle2 className="h-3.5 w-3.5 text-secondary" aria-hidden /> Passed review
          </span>
          <Link href={`/recipient/food/${listing.id}`} className={buttonStyles("soft", "sm")}>
            View &amp; reserve
          </Link>
        </div>
      </div>
    </article>
  );
}

function DemoAvailableFood() {
  const { donations, reserveFood } = useApp();
  const router = useRouter();
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("expiry");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [reserving, setReserving] = useState<Donation | null>(null);
  const [quantity, setQuantity] = useState("");

  const available = donations.filter(
    (item) => item.status === "available" && item.availableQty > 0 && !isExpired(item.expiresAt)
  );

  const filtered = useMemo(() => {
    const rows = available.filter((item) => {
      if (category !== "all" && item.category !== category) return false;
      if (verifiedOnly && item.verification !== "verified") return false;
      if (expiringOnly && daysUntil(item.expiresAt) > 2) return false;
      if (search) {
        const haystack = `${item.name} ${item.category} ${item.description} ${item.donor.organization ?? item.donor.name} ${item.pickupLocation}`.toLowerCase();
        if (!haystack.includes(search.toLowerCase())) return false;
      }
      return true;
    });
    return rows.sort((a, b) => {
      if (sort === "quantity") return b.availableQty - a.availableQty;
      if (sort === "newest") return b.createdAt.localeCompare(a.createdAt);
      if (sort === "name") return a.name.localeCompare(b.name);
      return daysUntil(a.expiresAt) - daysUntil(b.expiresAt);
    });
  }, [available, category, verifiedOnly, expiringOnly, search, sort]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const openReserve = (donation: Donation) => {
    setReserving(donation);
    setQuantity(String(Math.min(5, donation.availableQty)));
  };

  const confirmReserve = () => {
    if (!reserving) return;
    const amount = Number(quantity);
    if (!amount || amount <= 0) return;
    const reservation = reserveFood(reserving.id, amount);
    if (reservation) {
      setReserving(null);
      router.push("/recipient/reservations");
    }
  };

  const reset = () => {
    setCategory("all");
    setSearch("");
    setSort("expiry");
    setVerifiedOnly(false);
    setExpiringOnly(false);
    setPage(1);
  };

  const totalAvailable = available.reduce((sum, item) => sum + item.availableQty, 0);
  const now = Date.now();
  const expiringSoon = available.filter((item) => {
    const expiresAt = new Date(item.expiresAt).getTime();
    return expiresAt > now && expiresAt - now <= 24 * 60 * 60 * 1000;
  }).length;
  const verified = available.filter((item) => item.verification === "verified").length;

  return (
    <>
      <PageHeader
        title="Available Food"
        description="Browse safely verified food donations and place a provisional reservation."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-white px-3 py-2 text-caption text-muted">
            <Sparkles className="h-4 w-4 text-secondary" /> AI matches sorted by urgency and expiry
          </span>
        }
      />

      <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Available Listings" value={available.length} icon={UtensilsCrossed} />
        <StatCard label="Total Available" value={`${totalAvailable} units`} icon={PackageCheck} tone="blue" />
        <StatCard label="Expiring Soon" value={expiringSoon} icon={CalendarClock} tone="amber" hint="Within 24 hours" />
        <StatCard label="Verified Food" value={verified} icon={CheckCircle2} hint="Passed advisory checks" />
      </div>

      <div className="card mt-4 p-3 md:p-4">
        <div className="space-y-3">
          <Tabs
            options={[
              { value: "all", label: "All food", count: available.length },
              ...categories.map((item) => ({
                value: item,
                label: item,
                count: available.filter((donation) => donation.category === item).length,
              })),
            ]}
            value={category}
            onChange={(value) => { setCategory(value); setPage(1); }}
          />
          <div className="flex flex-col gap-2 lg:flex-row">
            <SearchField
              value={search}
              onChange={(value) => { setSearch(value); setPage(1); }}
              placeholder="Search food, donor, or pickup area..."
              className="flex-1"
              ariaLabel="Search available food"
            />
            <Select value={sort} onChange={(event) => setSort(event.target.value)} className="lg:w-48" aria-label="Sort available food">
              <option value="expiry">Expiring soonest</option>
              <option value="newest">Newest first</option>
              <option value="quantity">Most available</option>
              <option value="name">Name A–Z</option>
            </Select>
            <Button variant="outline" onClick={reset}><Filter className="h-4 w-4" /> Reset</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-caption text-ink">
              <input type="checkbox" checked={verifiedOnly} onChange={(event) => { setVerifiedOnly(event.target.checked); setPage(1); }} className="h-4 w-4 rounded accent-[#245C45]" />
              Verified only
            </label>
            <label className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-caption text-ink">
              <input type="checkbox" checked={expiringOnly} onChange={(event) => { setExpiringOnly(event.target.checked); setPage(1); }} className="h-4 w-4 rounded accent-[#245C45]" />
              Expiring within 2 days
            </label>
            <p className="text-caption text-muted">{filtered.length} listing{filtered.length === 1 ? "" : "s"} found</p>
          </div>
        </div>
      </div>

      {visible.length ? (
        <>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((donation) => (
              <FoodCard
                key={donation.id}
                donation={donation}
                href={`/recipient/food/${donation.id}`}
                imageSrc={categoryImageSrc(donation.category)}
                action={<Button size="sm" variant="soft" onClick={() => openReserve(donation)}>Reserve</Button>}
              />
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} totalItems={filtered.length} label="listings" />
            <p className="flex items-center gap-1.5 text-caption text-muted"><Leaf className="h-3.5 w-3.5 text-secondary" /> Reservations hold quantity until confirmed or expired.</p>
          </div>
        </>
      ) : (
        <div className="mt-4">
          <EmptyState
            icon={SearchX}
            title="No available food matches"
            description="Try clearing filters or checking back later. New verified donations appear here automatically."
            action={<Button variant="outline" onClick={reset}>Clear filters</Button>}
          />
        </div>
      )}

      <div className="card mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-label font-semibold text-ink">How matching works</p>
          <p className="text-caption text-muted">Recipients are prioritised by urgency, eligibility, match score, and available quantity.</p>
        </div>
        <p className="rounded-lg bg-lightgreen px-3 py-2 text-caption text-primary">Provisional holds reduce available quantity immediately.</p>
      </div>

      <Modal
        open={Boolean(reserving)}
        onClose={() => setReserving(null)}
        title="Reserve food"
        description={reserving ? `${reserving.name} · ${reserving.donor.organization ?? reserving.donor.name}` : ""}
        footer={
          <>
            <Button variant="outline" onClick={() => setReserving(null)}>Cancel</Button>
            <Button onClick={confirmReserve} disabled={!quantity || Number(quantity) <= 0 || Number(quantity) > (reserving?.availableQty ?? 0)}>
              Create provisional hold
            </Button>
          </>
        }
      >
        {reserving ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-page p-3">
                <p className="text-caption text-muted">Available</p>
                <p className="mt-1 text-h3 text-ink">{reserving.availableQty} {reserving.unit}</p>
              </div>
              <div className="rounded-xl bg-page p-3">
                <p className="text-caption text-muted">Expiry:</p>
                <p className="mt-1 text-h3 text-ink">{getExpiryLabel(reserving.expiresAt)}</p>
              </div>
            </div>
            <Field label={`Quantity (${reserving.unit})`} htmlFor="reserve-quantity" required hint="Submitting a claim holds this quantity provisionally for 15 minutes.">
              <Input
                id="reserve-quantity"
                type="number"
                min={1}
                max={reserving.availableQty}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
            </Field>
            <div className="flex flex-wrap gap-2">
              {[5, 10, reserving.availableQty].filter((value, index, array) => value > 0 && value <= reserving.availableQty && array.indexOf(value) === index).map((value) => (
                <Button key={value} size="sm" variant="outline" onClick={() => setQuantity(String(value))}>
                  {value === reserving.availableQty ? `Max (${value})` : value}
                </Button>
              ))}
            </div>
            <div className="rounded-xl bg-lightgreen p-3 text-caption text-muted">
              Claiming holds the quantity immediately. Confirm it from your Reservations page within 15 minutes to keep the allocation.
            </div>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
