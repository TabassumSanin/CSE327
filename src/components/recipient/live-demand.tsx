"use client";

import { useRef, useState } from "react";
import { Megaphone, Radio } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useSession } from "@/components/providers/session-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { JoinOrganisation } from "@/components/recipient/join-organisation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { api, ApiError, type DemandSummary } from "@/lib/api";
import { organisationStep } from "@/lib/api/admin";
import {
  DIETARY_OPTIONS, EMPTY_DEMAND, MAX_OPEN_DEMANDS, TRANSPORT_LABELS, URGENCY_OPTIONS, demandRequest, openDemands,
} from "@/lib/api/demands";
import { CATEGORY_LABELS, categoryLabel, quantityText } from "@/lib/api/listings";
import { UNITS } from "@/lib/api/submissions";
import { useApiData } from "@/lib/use-api-data";
import { formatDateTime } from "@/lib/utils";

const STATUS: Record<string, { badge: string; label: string }> = {
  open: { badge: "active", label: "Open" },
  closed: { badge: "inactive", label: "Closed" },
  expired: { badge: "expired", label: "Expired" },
};

/** Post, see and close the recipient's own food demands (/api/v1/demands). */
export function LiveDemand() {
  const { notify } = useApp();
  const { state } = useSession();
  const { data, error, reload } = useApiData<DemandSummary[]>("/demands");
  const [form, setForm] = useState(EMPTY_DEMAND);
  const [errors, setErrors] = useState<{ quantity?: string; neededBy?: string }>({});
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const inFlight = useRef(false);

  const member = state.status === "signed-in" && organisationStep(state.user.memberships) === "member";
  const open = openDemands(data ?? []).length;
  const set = (key: "category" | "quantity" | "unit" | "urgency" | "neededBy" | "transport") =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setForm({ ...form, [key]: event.target.value });
      setErrors({});
    };

  const send = async (key: string, path: string, body: unknown, done: string) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(key);
    setFailure(null);
    try {
      await api.post(path, body);
      notify(done);
      return true;
    } catch (caught) {
      setFailure(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      return false;
    } finally {
      inFlight.current = false;
      setBusy(null);
      reload();
    }
  };

  const post = async (event: React.FormEvent) => {
    event.preventDefault();
    const request = demandRequest(form);
    setErrors(request.errors);
    if (request.body && (await send("new", "/demands", request.body, "Demand posted. It stays open for 24 hours."))) {
      setForm(EMPTY_DEMAND);
    }
  };

  return (
    <>
      <PageHeader
        title="Post food demand"
        description="Tell the platform what you need. Suggested Matches compares your open demands with the available food."
        eyebrow={data ? `${open} of ${MAX_OPEN_DEMANDS} open demands used` : undefined}
        actions={<Badge tone="green"><Radio className="h-3.5 w-3.5" aria-hidden /> Live data</Badge>}
      />
      <JoinOrganisation />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {failure ? <ApiErrorNotice error={failure} /> : null}
      <div className="mt-5 grid gap-5 lg:grid-cols-2 lg:items-start">
        <SectionCard title="New demand" description="Stays open for 24 hours. A demand never reserves food by itself.">
          <form onSubmit={post} noValidate className="grid gap-4 sm:grid-cols-2">
            <Field label="Food category" htmlFor="demand-category" required className="sm:col-span-2">
              <Select id="demand-category" value={form.category} onChange={set("category")}>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Quantity" htmlFor="demand-quantity" required error={errors.quantity}>
              <Input id="demand-quantity" inputMode="decimal" autoComplete="off" value={form.quantity} onChange={set("quantity")} />
            </Field>
            <Field label="Unit" htmlFor="demand-unit" required>
              <Select id="demand-unit" value={form.unit} onChange={set("unit")}>
                {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
              </Select>
            </Field>
            <Field label="Urgency" htmlFor="demand-urgency" required hint={URGENCY_OPTIONS.find((item) => item.value === form.urgency)?.hint}>
              <Select id="demand-urgency" value={form.urgency} onChange={set("urgency")}>
                {URGENCY_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
            </Field>
            <Field label="Transport" htmlFor="demand-transport">
              <Select id="demand-transport" value={form.transport} onChange={set("transport")}>
                <option value="">Not decided</option>
                {Object.entries(TRANSPORT_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Needed by" htmlFor="demand-needed" error={errors.neededBy} hint="Optional" className="sm:col-span-2">
              <Input id="demand-needed" type="datetime-local" value={form.neededBy} onChange={set("neededBy")} />
            </Field>
            <fieldset className="sm:col-span-2">
              <legend className="text-label font-medium text-ink">Dietary needs</legend>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">
                {DIETARY_OPTIONS.map((item) => (
                  <label key={item} className="inline-flex items-center gap-2 text-small text-ink">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#245C45]"
                      checked={form.dietaryNeeds.includes(item)}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          dietaryNeeds: event.target.checked
                            ? [...form.dietaryNeeds, item]
                            : form.dietaryNeeds.filter((need) => need !== item),
                        })
                      }
                    />
                    {item}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="sm:col-span-2">
              <Button type="submit" loading={busy === "new"} disabled={busy !== null || !member || open >= MAX_OPEN_DEMANDS}>
                <Megaphone className="h-4 w-4" aria-hidden /> Post demand
              </Button>
              {open >= MAX_OPEN_DEMANDS ? (
                <p className="mt-2 text-caption text-muted">You have {MAX_OPEN_DEMANDS} open demands. Close one before posting another.</p>
              ) : null}
            </div>
          </form>
        </SectionCard>
        <SectionCard title="My demands" description="Newest first">
          {data === null ? (
            error ? null : <p role="status" className="text-small text-muted">Loading demands…</p>
          ) : data.length === 0 ? (
            <p className="py-4 text-small text-muted">You have not posted a demand yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {data.map((item) => {
                const view = STATUS[item.status] ?? { badge: item.status, label: item.status };
                const facts = [
                  `${URGENCY_OPTIONS.find((option) => option.value === item.urgency)?.label ?? item.urgency} urgency`,
                  item.needed_by ? `needed by ${formatDateTime(item.needed_by)}` : "",
                  item.transport ? (TRANSPORT_LABELS[item.transport] ?? item.transport) : "",
                  ...item.dietary_needs,
                ].filter(Boolean);
                return (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-label font-semibold text-ink">
                        {categoryLabel(item.category)}, {quantityText(item.quantity_needed, item.quantity_unit)}
                      </p>
                      <p className="break-words text-caption text-muted">{facts.join(" · ")}</p>
                      {item.status === "open" ? (
                        <p className="text-caption text-muted">Closes {formatDateTime(item.expires_at)}</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <StatusBadge status={view.badge} label={view.label} />
                      {item.status === "open" ? (
                        <Button
                          size="sm"
                          variant="outline"
                          loading={busy === item.id}
                          disabled={busy !== null}
                          onClick={() => void send(item.id, `/demands/${item.id}/close`, undefined, "Demand closed.")}
                        >
                          Close
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      </div>
    </>
  );
}
