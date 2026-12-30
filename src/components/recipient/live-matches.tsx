"use client";

import Link from "next/link";
import { Radio, RefreshCw, Sparkles } from "lucide-react";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { JoinOrganisation } from "@/components/recipient/join-organisation";
import { Badge } from "@/components/ui/badge";
import { Button, buttonStyles } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/charts";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import type { SuggestedMatch } from "@/lib/api";
import { categoryLabel, quantityText, safeUntilText } from "@/lib/api/listings";
import { useApiData } from "@/lib/use-api-data";

const PARTS = [
  ["shelf_life", "Time left before the safe time"],
  ["quantity", "Quantity"],
  ["dietary", "Dietary needs"],
  ["priority", "Urgency"],
] as const;

/** Food that fits the recipient's open demands (GET /api/v1/matches). */
export function LiveMatches() {
  const { data, error, reload } = useApiData<SuggestedMatch[]>("/matches");
  return (
    <>
      <PageHeader
        title="Suggested Matches"
        description="Available food that fits your open demands, best first. A suggestion never reserves food."
        actions={
          <>
            <Badge tone="green"><Radio className="h-3.5 w-3.5" aria-hidden /> Live data</Badge>
            <Button variant="outline" onClick={reload}><RefreshCw className="h-4 w-4" aria-hidden /> Refresh</Button>
          </>
        }
      />
      <JoinOrganisation />
      <p className="mt-4 text-caption text-muted">
        Scored with fixed rules, not AI: time left, quantity, dietary needs and urgency. Distance is not included yet.
      </p>
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Finding matches…</p>
      ) : data.length === 0 ? (
        <div className="mt-5">
          <EmptyState
            icon={Sparkles}
            title="No matches right now"
            description="Post a demand for a food category that is available, or check again later."
            action={<Link href="/recipient/demand" className={buttonStyles()}>Post a demand</Link>}
          />
        </div>
      ) : (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
          {data.map((match) => (
            <li key={match.listing_id} className="card flex flex-col p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-label font-semibold text-ink">{match.title || "Untitled"}</h2>
                  <p className="text-caption text-muted">
                    {categoryLabel(match.category)} · {quantityText(match.available_quantity, match.quantity_unit)} available
                  </p>
                  <p className="text-caption text-muted">{safeUntilText(match.safe_until)}</p>
                </div>
                <p className="shrink-0 text-right">
                  <span className="block font-display text-h2 text-primary">{match.score}%</span>
                  <span className="text-caption text-muted">match</span>
                </p>
              </div>
              <div className="mt-3 grid gap-2">
                {PARTS.map(([key, label]) => (
                  <div key={key}>
                    <p className="flex justify-between text-caption text-muted"><span>{label}</span><span>{match[key]}%</span></p>
                    <ProgressBar value={match[key]} showValue={false} ariaLabel={label} />
                  </div>
                ))}
              </div>
              {match.ask_donor.length ? (
                <p className="mt-3 rounded-xl bg-risk-soon-bg p-3 text-caption text-ink">
                  Not confirmed by the donor: {match.ask_donor.join(", ")}. Check before you eat or serve it.
                </p>
              ) : null}
              <div className="mt-auto pt-4">
                <Link href={`/recipient/food/${match.listing_id}`} className={buttonStyles()}>View and reserve</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
