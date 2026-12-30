"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Megaphone,
  ShoppingBasket,
  Truck,
} from "lucide-react";
import { LiveDemand } from "@/components/recipient/live-demand";
import { useApp } from "@/components/providers/app-provider";
import { useSession } from "@/components/providers/session-provider";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { Field, Input, Select } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { StatCard } from "@/components/ui/stat-card";
import { currentRecipient } from "@/data/mock";
import { foodCategories } from "@/lib/nav";
import { formatDate, formatDateTime } from "@/lib/utils";
import type { Demand, Donation, Urgency } from "@/types";

/**
 * Approved urgency vocabulary (SRS E16): exactly these four values.
 * Urgency describes how badly food is needed. It is a demand concept and is
 * deliberately kept visually and verbally separate from food-safety risk.
 * No urgent-food expiry or matching timing rule is defined here — that
 * question stays open (SRS Appendix C, TBD-17).
 */
const urgencyOptions: { value: Urgency; label: string; hint: string }[] = [
  { value: "low", label: "Low", hint: "Needed when convenient" },
  { value: "normal", label: "Normal", hint: "Needed within the usual week" },
  { value: "high", label: "High", hint: "Needed within a day or two" },
  { value: "urgent", label: "Urgent", hint: "Needed as soon as possible" },
];

const units = ["kg", "g", "litre", "ml", "pieces", "packs", "boxes", "bags", "trays"];

function urgencyLabel(urgency: Urgency): string {
  return urgencyOptions.find((option) => option.value === urgency)?.label ?? urgency;
}

/** Live data when sign-in is configured; otherwise (demo mode) the sample-data screen, unchanged. */
export default function PostDemandPage() {
  const { state } = useSession();
  if (state.status === "unconfigured") return <DemoPostDemand />;
  return <LiveDemand />;
}

function DemoPostDemand() {
  const { demands, createDemand, closeDemand, notify } = useApp();
  const myDemands = demands.filter((item) => item.recipient === currentRecipient.organization);
  const openDemands = myDemands.filter((item) => item.status === "open");

  const [category, setCategory] = useState<Donation["category"]>("Prepared Food");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("kg");
  const [urgency, setUrgency] = useState<Urgency>("normal");
  const [dietaryNeeds, setDietaryNeeds] = useState("");
  const [neededBy, setNeededBy] = useState("");
  const [transport, setTransport] = useState<Demand["transport"]>("Van");
  const [pickupAddress, setPickupAddress] = useState(
    "Hope Community Kitchen, Mirpur 10, Dhaka"
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [created, setCreated] = useState<Demand | null>(null);

  const openCount = openDemands.length;

  const validate = () => {
    const next: Record<string, string> = {};
    const amount = Number(quantity);
    if (!amount || amount <= 0) next.quantity = "Enter a quantity greater than zero.";
    if (!neededBy) next.neededBy = "Select when the food is needed.";
    else if (new Date(neededBy) <= new Date()) next.neededBy = "The needed-by time must be in the future.";
    if (!pickupAddress.trim()) next.pickupAddress = "Confirm the pickup address.";
    if (openCount >= 3) next.form = "You already have 3 open demands. Close one before posting another.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!validate()) {
      notify("Please fix the highlighted fields before posting the demand.", "error");
      return;
    }
    const demand = createDemand({
      category,
      quantity: Number(quantity),
      unit,
      urgency,
      dietaryNeeds: dietaryNeeds.trim(),
      transport,
      pickupAddress: pickupAddress.trim(),
      neededBy,
    });
    if (demand) {
      setCreated(demand);
      setQuantity("");
      setDietaryNeeds("");
      setNeededBy("");
    }
  };

  const chip = (selected: boolean) =>
    `rounded-full border px-3 py-1.5 text-caption font-medium transition ${
      selected
        ? "border-primary bg-primary text-white"
        : "border-line bg-white text-muted hover:border-secondary hover:text-primary"
    }`;

  return (
    <>
      <PageHeader
        title="Post food demand"
        description="Tell the platform what you need. Open demands are visible to the Matching Agent, which uses them to suggest listings."
        eyebrow={`${openCount} of 3 open demands used`}
      />

      {created ? (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-risk-safe/25 bg-softgreen p-3">
          <p className="flex items-start gap-2 text-small text-ink">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-risk-safe" />
            Demand {created.id} posted for {created.quantity} {created.unit} of {created.category} food.
            It stays open for 24 hours and never reserves food by itself.
          </p>
          <Button size="sm" variant="outline" onClick={() => setCreated(null)}>
            Post another
          </Button>
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <form onSubmit={submit} className="space-y-4" noValidate>
          <SectionCard title="What do you need?" description="The Matching Agent pairs this with available listings">
            <p className="label">Food category <span className="text-[#B4473D]">*</span></p>
            <div className="flex flex-wrap gap-2">
              {foodCategories.map((item) => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setCategory(item.name as Donation["category"])}
                  aria-pressed={category === item.name}
                  className={chip(category === item.name)}
                >
                  {item.name}
                </button>
              ))}
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Quantity needed" htmlFor="demand-quantity" required error={errors.quantity}>
                  <Input
                    id="demand-quantity"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(event) => { setQuantity(event.target.value); setErrors((prev) => ({ ...prev, quantity: "" })); }}
                    placeholder="0"
                  />
                </Field>
                <Field label="Unit" htmlFor="demand-unit" required>
                  <Select id="demand-unit" value={unit} onChange={(event) => setUnit(event.target.value)}>
                    {units.map((item) => <option key={item} value={item}>{item}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Dietary needs" htmlFor="demand-dietary" hint="Optional — helps the Matching Agent avoid unsuitable food.">
                <Input
                  id="demand-dietary"
                  value={dietaryNeeds}
                  onChange={(event) => setDietaryNeeds(event.target.value)}
                  placeholder="e.g. Halal only, no nuts"
                />
              </Field>
            </div>
          </SectionCard>

          <SectionCard title="Urgency" description="How badly the food is needed (SRS E16)">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {urgencyOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setUrgency(option.value)}
                  aria-pressed={urgency === option.value}
                  className={`rounded-xl border p-3 text-left transition ${
                    urgency === option.value
                      ? "border-primary bg-softgreen"
                      : "border-line bg-white hover:border-secondary"
                  }`}
                >
                  <p className="text-label font-semibold text-ink">{option.label}</p>
                  <p className="mt-0.5 text-caption text-muted">{option.hint}</p>
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-page p-3 text-caption text-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              Urgency is a demand concept, separate from food-safety risk. It does not change how long a
              listing stays safe or how long a claim hold lasts.
            </p>
          </SectionCard>

          <SectionCard title="Pickup" description="When and where the food should arrive">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Needed by" htmlFor="demand-needed-by" required error={errors.neededBy}>
                <Input
                  id="demand-needed-by"
                  type="datetime-local"
                  value={neededBy}
                  onChange={(event) => { setNeededBy(event.target.value); setErrors((prev) => ({ ...prev, neededBy: "" })); }}
                />
              </Field>
              <Field label="Transport" htmlFor="demand-transport" required>
                <Select
                  id="demand-transport"
                  value={transport}
                  onChange={(event) => setTransport(event.target.value as Demand["transport"])}
                >
                  <option value="Van">Van</option>
                  <option value="Bike">Bike</option>
                  <option value="On foot">On foot</option>
                </Select>
              </Field>
              <Field label="Pickup address" htmlFor="demand-address" required error={errors.pickupAddress} className="sm:col-span-2" hint="Filled from your profile — edit if needed.">
                <Input
                  id="demand-address"
                  value={pickupAddress}
                  onChange={(event) => { setPickupAddress(event.target.value); setErrors((prev) => ({ ...prev, pickupAddress: "" })); }}
                />
              </Field>
            </div>

            {errors.form ? (
              <p className="mt-3 flex items-start gap-2 rounded-xl border border-[#F0DFA8] bg-warning/60 p-2.5 text-caption text-[#7A5A0B]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {errors.form}
              </p>
            ) : null}

            <Button type="submit" className="mt-4 w-full sm:w-auto">
              <Megaphone className="h-4 w-4" /> Post demand
            </Button>
          </SectionCard>
        </form>

        <aside className="space-y-4">
          <SectionCard title="Your open demands" description={`${openCount} open · closes automatically after 24 hours`}>
            {openDemands.length ? (
              <ul className="space-y-3">
                {openDemands.map((demand) => (
                  <li key={demand.id} className="rounded-xl border border-line p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-label font-semibold text-ink">
                          {demand.quantity} {demand.unit} · {demand.category}
                        </p>
                        <p className="mt-0.5 text-caption text-muted">{demand.id} · urgency {urgencyLabel(demand.urgency)}</p>
                      </div>
                      <Button size="sm" variant="outline" onClick={() => closeDemand(demand.id)}>
                        Close
                      </Button>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-caption text-muted">
                      <CalendarClock className="h-3.5 w-3.5" /> Needed by {formatDateTime(demand.neededBy)}
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-caption text-muted">
                      <Clock className="h-3.5 w-3.5" /> Expires {formatDateTime(demand.expiresAt)}
                    </p>
                    {demand.dietaryNeeds ? (
                      <p className="mt-1 flex items-center gap-1.5 text-caption text-muted">
                        <ShoppingBasket className="h-3.5 w-3.5" /> {demand.dietaryNeeds}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-small text-muted">
                No open demands. Post one so the Matching Agent knows what you need.
              </p>
            )}
          </SectionCard>

          <SectionCard title="How demands work">
            <ul className="space-y-2 text-caption text-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                A demand closes automatically after 24 hours, when you close it early, or when a claim
                on the matched listing is completed.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                You can keep at most 3 open demands at a time.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                A demand never reserves food. The Matching Agent only uses it to suggest listings; you
                still submit a claim yourself.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                Individual recipients can use the demand flow without an organisation (U18). Their
                eligibility rules are still being defined (TBD-14).
              </li>
            </ul>
          </SectionCard>
        </aside>
      </div>
    </>
  );
}
