"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Info, Radio, ShieldCheck } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { useApp } from "@/components/providers/app-provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { api, ApiError, type ListingSummary } from "@/lib/api";
import { CATEGORY_LABELS } from "@/lib/api/listings";
import {
  ALLERGENS,
  EMPTY_FORM,
  STORAGE_LABELS,
  UNITS,
  checkListingForm,
  latestSafeTime,
  needsTemperature,
  toggleAllergen,
  type FormErrors,
  type ListingForm,
} from "@/lib/api/submissions";
import { formatDateTime } from "@/lib/utils";

/** The signed-in donor's food form (POST /api/v1/listings). Every listing waits for review. */
export function LiveAddDonation() {
  const { notify } = useApp();
  const router = useRouter();
  const [form, setForm] = useState<ListingForm>(EMPTY_FORM);
  const [errors, setErrors] = useState<FormErrors>({});
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [sending, setSending] = useState(false);
  const inFlight = useRef(false);

  const set = <K extends keyof ListingForm>(key: K, value: ListingForm[K]) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };

  const text = (key: "title" | "description" | "quantity" | "temperature" | "preparedAt" | "safeUntil" | "pickupStart" | "pickupEnd" | "pickupAddress" | "pickupInstructions") => ({
    id: `listing-${key}`,
    value: form[key],
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, event.target.value),
  });

  const latest = latestSafeTime(form.category, form.storage, form.preparedAt, form.temperature);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (inFlight.current) return;
    setFailure(null);
    const check = checkListingForm(form);
    if (!check.ok) {
      setErrors(check.errors);
      notify("Please fix the highlighted fields.", "error");
      return;
    }
    inFlight.current = true;
    setSending(true);
    try {
      await api.post<ListingSummary>("/listings", check.body);
      notify("Food submitted. An administrator will review it.");
      router.push("/donor/donations");
    } catch (caught) {
      setFailure(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      setSending(false);
      inFlight.current = false;
    }
  };

  return (
    <>
      <PageHeader
        title="Add Donation"
        description="Share surplus food. An administrator reviews every listing before recipients see it."
        actions={
          <>
            <Badge tone="green">
              <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
            </Badge>
            <Link href="/donor/donations" className={buttonStyles("outline")}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Back to donations
            </Link>
          </>
        }
      />

      <form onSubmit={submit} className="mt-5 max-w-3xl space-y-4" noValidate>
        <SectionCard title="Food Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Food name" htmlFor="listing-title" required error={errors.title} className="sm:col-span-2">
              <Input {...text("title")} maxLength={120} placeholder="e.g. Vegetable curry" />
            </Field>
            <Field label="Category" htmlFor="listing-category" required>
              <Select id="listing-category" value={form.category} onChange={(event) => { set("category", event.target.value); set("safeUntil", form.safeUntil); }}>
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Quantity" htmlFor="listing-quantity" required error={errors.quantity}>
                <Input {...text("quantity")} inputMode="decimal" placeholder="e.g. 10" />
              </Field>
              <Field label="Unit" htmlFor="listing-unit" required>
                <Select id="listing-unit" value={form.unit} onChange={(event) => set("unit", event.target.value)}>
                  {UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                </Select>
              </Field>
            </div>
            <Field label="Description" htmlFor="listing-description" error={errors.description} hint="Ingredients and packaging" className="sm:col-span-2">
              <Textarea {...text("description")} rows={3} maxLength={2000} />
            </Field>
          </div>
          <fieldset className="mt-4">
            <legend className="label">Allergens <span className="text-[#B4473D]">*</span></legend>
            <div className="flex flex-wrap gap-2">
              {ALLERGENS.map((allergen) => {
                const selected = form.allergens.includes(allergen);
                return (
                  <button
                    key={allergen}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => set("allergens", toggleAllergen(form.allergens, allergen))}
                    className={`rounded-full border px-3 py-1.5 text-caption font-medium transition ${
                      selected ? "border-primary bg-primary text-white" : "border-line bg-white text-muted hover:border-secondary hover:text-primary"
                    }`}
                  >
                    {allergen}
                  </button>
                );
              })}
            </div>
            {errors.allergens ? <p role="alert" className="mt-1 text-caption text-[#B4473D]">{errors.allergens}</p> : null}
          </fieldset>
        </SectionCard>

        <SectionCard title="Preparation & Safety">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Storage" htmlFor="listing-storage" required>
              <Select id="listing-storage" value={form.storage} onChange={(event) => { set("storage", event.target.value); set("temperature", form.temperature); set("safeUntil", form.safeUntil); }}>
                {Object.entries(STORAGE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </Field>
            <Field label="Temperature (°C)" htmlFor="listing-temperature" required={needsTemperature(form.storage)} error={errors.temperature} hint={needsTemperature(form.storage) ? "Required for this storage" : "Optional"}>
              <Input {...text("temperature")} placeholder="e.g. 4" />
            </Field>
            <Field label="Prepared at" htmlFor="listing-preparedAt" required error={errors.preparedAt}>
              <Input {...text("preparedAt")} type="datetime-local" />
            </Field>
            <Field
              label="Safe until"
              htmlFor="listing-safeUntil"
              required
              error={errors.safeUntil}
              hint={latest ? `Latest allowed: ${formatDateTime(latest.toISOString())}` : "Enter the preparation time first"}
            >
              <Input {...text("safeUntil")} type="datetime-local" />
            </Field>
          </div>
        </SectionCard>

        <SectionCard title="Pickup Details">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Pickup starts" htmlFor="listing-pickupStart" required error={errors.pickupStart}>
              <Input {...text("pickupStart")} type="datetime-local" />
            </Field>
            <Field label="Pickup ends" htmlFor="listing-pickupEnd" required error={errors.pickupEnd}>
              <Input {...text("pickupEnd")} type="datetime-local" />
            </Field>
            <Field label="Pickup address" htmlFor="listing-pickupAddress" required error={errors.pickupAddress} className="sm:col-span-2">
              <Input {...text("pickupAddress")} maxLength={300} placeholder="Building, road, area, city" />
            </Field>
            <Field label="Pickup instructions" htmlFor="listing-pickupInstructions" error={errors.pickupInstructions} className="sm:col-span-2">
              <Textarea {...text("pickupInstructions")} rows={2} maxLength={500} />
            </Field>
          </div>
          <p className="mt-4 flex items-start gap-2 rounded-xl bg-lightgreen p-3 text-caption text-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            Photo upload is not available yet. Describe the food and its packaging instead.
          </p>
          <label className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-page p-3 text-small text-ink">
            <input
              type="checkbox"
              checked={form.declared}
              onChange={(event) => set("declared", event.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-[#245C45]"
            />
            I confirm this food was handled safely and is suitable to share.
          </label>
          {errors.declared ? <p role="alert" className="mt-1 text-caption text-[#B4473D]">{errors.declared}</p> : null}
        </SectionCard>

        {failure ? <ApiErrorNotice error={failure} /> : null}
        <div className="flex justify-end">
          <Button type="submit" loading={sending}>
            {sending ? "Submitting…" : <><ShieldCheck className="h-4 w-4" aria-hidden /> Submit for review</>}
          </Button>
        </div>
      </form>
    </>
  );
}
