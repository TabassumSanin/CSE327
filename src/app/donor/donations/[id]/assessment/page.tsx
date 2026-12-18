"use client";

import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Info,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
} from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { Button, buttonStyles } from "@/components/ui/button";
import { InfoRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { CRITICAL_LEVEL, RISK_BANDS } from "@/lib/assessment";
import { useCountdown } from "@/lib/use-countdown";
import { categorySlug, formatDate, formatDateTime } from "@/lib/utils";
import type { DonationAssessment } from "@/types";

const levelStyles: Record<DonationAssessment["level"], string> = {
  low: "bg-risk-safe-bg text-risk-safe border-risk-safe/25",
  medium: "bg-risk-soon-bg text-risk-soon border-risk-soon/25",
  high: "bg-risk-review-bg text-risk-review border-risk-review/25",
  critical: "bg-risk-review-bg text-risk-review border-risk-review/25",
};

const levelLabels: Record<DonationAssessment["level"], string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export default function FreshnessAssessmentPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { donations } = useApp();
  const donation = donations.find((item) => item.id === params.id);
  const countdown = useCountdown(donation?.expiresAt ?? new Date().toISOString());

  if (!donation) {
    return (
      <EmptyState
        icon={Info}
        title="Listing not found"
        description="This donation does not exist or was removed."
        action={<Link href="/donor/donations" className={buttonStyles()}>Back to my donations</Link>}
      />
    );
  }

  const assessment = donation.assessment;
  const pendingReview = donation.status === "pending-review";
  const meterPercent = assessment ? Math.min(100, Math.max(0, assessment.score)) : 0;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: "My Donations", href: "/donor/donations" },
          { label: donation.name, href: `/donor/donations/${donation.id}` },
          { label: "Freshness assessment" },
        ]}
      />

      <PageHeader
        className="mt-2"
        eyebrow={donation.id}
        title="AI freshness result"
        description={`Perishability Agent assessment for ${donation.name}. The assessment is advisory — publication follows administrator approval.`}
        actions={
          <Link href={`/donor/donations/${donation.id}`} className={buttonStyles("outline")}>
            <ArrowLeft className="h-4 w-4" /> Back to listing
          </Link>
        }
      />

      <div className="mt-4 grid gap-4 xl:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <SectionCard bodyClassName="p-0 md:p-0">
            <div className="relative aspect-[16/9] w-full overflow-hidden bg-lightgreen">
              <Image
                src={`/images/food-${categorySlug(donation.category)}.svg`}
                alt={`${donation.name} illustration`}
                fill
                className="object-cover"
                sizes="(max-width: 1280px) 100vw, 60vw"
                priority
              />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-[#1B2C23]/70 to-transparent p-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-caption font-medium text-ink">
                  <ThermometerSnowflake className="h-3.5 w-3.5 text-primary" /> {donation.storage}
                </span>
                <span className="rounded-full bg-white/90 px-2.5 py-1 text-caption text-muted">
                  {donation.photos} photo{donation.photos === 1 ? "" : "s"} checked
                </span>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="Listing summary">
            <dl className="grid gap-x-6 sm:grid-cols-2">
              <InfoRow label="Food name" value={donation.name} />
              <InfoRow label="Category" value={donation.category} />
              <InfoRow label="Quantity" value={`${donation.quantity} ${donation.unit}`} />
              <InfoRow label="Prepared" value={formatDateTime(donation.preparedAt)} />
              <InfoRow label="Storage condition" value={donation.storage} />
              <InfoRow label="Temperature evidence" value={donation.temperature ?? "Not applicable"} />
            </dl>
          </SectionCard>

          <SectionCard
            title="Risk assessment"
            description={assessment ? "Result from the Perishability Agent" : "No AI assessment on record"}
          >
            {assessment ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="text-h1 text-ink">{assessment.score}<span className="text-small text-muted"> / 100</span></p>
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-caption font-semibold ${levelStyles[assessment.level]}`}>
                    <ShieldCheck className="h-3.5 w-3.5" /> {levelLabels[assessment.level]} risk
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 text-caption text-muted">
                    <Sparkles className="h-3.5 w-3.5 text-secondary" /> {assessment.confidence}
                  </span>
                </div>

                <div className="mt-4">
                  <div className="relative h-2.5 overflow-hidden rounded-full bg-[#E8EEEA]">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${meterPercent}%` }} />
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {RISK_BANDS.map((band) => (
                      <div
                        key={band.level}
                        className={`rounded-lg border p-2 text-center text-caption ${
                          band.level === assessment.level ? levelStyles[assessment.level] : "border-line bg-white text-muted"
                        }`}
                      >
                        <p className="font-semibold">{band.label}</p>
                        <p className="mt-0.5">{band.range}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-2 text-caption text-muted">
                    {CRITICAL_LEVEL.label} ({CRITICAL_LEVEL.range}) is the most severe food-perishability risk
                    category. Such a listing is not published and is flagged for priority admin review. It is
                    not proof of contamination, spoilage or that the food is unsafe.
                  </p>
                </div>

                <div className="mt-4 border-t border-line pt-4">
                  <p className="text-label font-semibold text-ink">What the AI saw</p>
                  <ul className="mt-2 space-y-2">
                    {assessment.observations.map((observation) => (
                      <li key={observation} className="flex items-start gap-2 text-small text-muted">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" /> {observation}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-3 flex items-start gap-2 rounded-xl bg-lightgreen p-3 text-caption text-muted">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    Storage tip: {assessment.storageTip}
                  </p>
                </div>
              </>
            ) : (
              <div className="flex items-start gap-3 rounded-xl bg-warning/60 p-3">
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#7A5A0B]" />
                <div>
                  <p className="text-label font-semibold text-ink">Not AI-checked</p>
                  <p className="mt-0.5 text-caption text-muted">
                    Rule-based estimate used. No Perishability Agent result is stored for this listing, so the
                    donor-declared safe time is shown without an AI score. Cooked food without an AI check goes
                    to the administrator&apos;s flagged list.
                  </p>
                </div>
              </div>
            )}
          </SectionCard>
        </div>

        <aside className="space-y-4">
          <SectionCard title="Safe time">
            <p className="text-caption text-muted">Final safe time (rule-based ceiling)</p>
            <p className="mt-1 text-h3 text-ink">{formatDateTime(donation.expiresAt)}</p>
            <div className="mt-3 rounded-xl bg-page p-3 text-center">
              <p className="text-caption text-muted">Safe time remaining</p>
              <p className={`mt-1 font-mono text-h1 ${countdown ? "text-primary" : "text-risk-review"}`}>
                {countdown ?? "Elapsed"}
              </p>
            </div>
            <p className="mt-3 flex items-start gap-2 text-caption text-muted">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
              The AI assessment does not extend the rule-based safe time. The final safe time is the shorter
              of the AI estimate and the rule-based limit for this food type.
            </p>
          </SectionCard>

          <SectionCard title="What happens next">
            <ul className="space-y-2 text-caption text-muted">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                {pendingReview
                  ? "The listing waits for administrator approval before it is published."
                  : "The listing was approved and published with the countdown running."}
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                The AI assessment is advisory. It never approves or publishes a listing on its own.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                High risk (67–84): not published; keep it out of sharing.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                Critical (85–100): not published; flagged for priority admin review.
              </li>
            </ul>
            <div className="mt-4 grid gap-2">
              <Button onClick={() => router.push(`/donor/donations/${donation.id}`)}>
                Continue to listing
              </Button>
              <Link href="/donor/add-donation" className={buttonStyles("outline")}>
                List more food
              </Link>
            </div>
          </SectionCard>

          <SectionCard title="Assessment record">
            <dl className="grid gap-x-6">
              <InfoRow label="Source" value={assessment ? (assessment.source === "ai" ? "AI assessment" : "Rule-based") : "Not AI-checked"} />
              <InfoRow label="Assessed at" value={assessment ? formatDateTime(assessment.assessedAt) : "—"} />
              <InfoRow label="Safe until" value={formatDate(donation.expiresAt)} />
            </dl>
            <p className="mt-3 text-caption text-muted">
              Sample assessment generated by the demo frontend — not a live AI service. In the real
              platform the Perishability Agent produces this result and an administrator approves
              publication.
            </p>
          </SectionCard>
        </aside>
      </div>
    </>
  );
}
