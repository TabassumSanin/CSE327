"use client";

import { Building2, HeartHandshake, PackageCheck, Radio, Scale, Users, UtensilsCrossed } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge } from "@/components/ui/badge";
import { BarChart } from "@/components/ui/charts";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import type { AdminReport } from "@/lib/api";
import { monthLabel } from "@/lib/api/admin";
import { quantityText } from "@/lib/api/listings";
import { useApiData } from "@/lib/use-api-data";

/** Platform totals from completed pickups (GET /api/v1/admin/report). */
export function LiveReports() {
  const { data, error, reload } = useApiData<AdminReport>("/admin/report");
  return (
    <>
      <PageHeader
        title="Reports & Analytics"
        description="Totals from completed pickups only."
        actions={<Badge tone="green"><Radio className="h-3.5 w-3.5" aria-hidden /> Live data</Badge>}
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading report…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Meals shared" value={data.meals} icon={UtensilsCrossed} hint={`1 meal = ${data.kg_per_meal} kg`} />
            <StatCard label="Food saved" value={quantityText(data.kg, "kg")} icon={Scale} tone="amber" />
            <StatCard label="Completed pickups" value={data.pickups} icon={PackageCheck} tone="blue" />
            <StatCard label="Active donors" value={data.donors} icon={HeartHandshake} />
            <StatCard label="Active recipients" value={data.recipients} icon={Users} />
            <StatCard label="Verified organisations" value={data.organisations} icon={Building2} />
          </div>
          {data.without_weight > 0 ? (
            <p className="mt-4 rounded-xl border border-line bg-cream px-3 py-2 text-caption text-muted">
              {data.without_weight} completed {data.without_weight === 1 ? "pickup has" : "pickups have"} no known weight,
              so {data.without_weight === 1 ? "it is" : "they are"} not in the kg and meal totals. Weight is never guessed.
            </p>
          ) : null}
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <SectionCard title="Completed pickups" description="Last 6 months">
              <BarChart data={data.months.map((item) => ({ label: monthLabel(item.month), value: item.pickups }))} valueLabel="pickups" ariaLabel="Completed pickups by month" />
            </SectionCard>
            <SectionCard title="Food saved (kg)" description="Last 6 months">
              <BarChart data={data.months.map((item) => ({ label: monthLabel(item.month), value: item.kg }))} valueLabel="kg" ariaLabel="Food saved in kg by month" />
            </SectionCard>
          </div>
        </>
      )}
    </>
  );
}
