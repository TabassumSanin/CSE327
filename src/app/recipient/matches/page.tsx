"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  History,
  Info,
  MapPin,
  Route,
  Sparkles,
  Truck,
} from "lucide-react";
import { LiveMatches } from "@/components/recipient/live-matches";
import { useApp } from "@/components/providers/app-provider";
import { useSession } from "@/components/providers/session-provider";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { Button, buttonStyles } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/charts";
import { EmptyState } from "@/components/ui/empty-state";
import { formatDateTime } from "@/lib/utils";
import type { Match } from "@/types";

function matchStatusPill(status: Match["status"]) {
  if (status === "suggested") return "border-primary/25 bg-softgreen text-primary";
  if (status === "declined") return "border-risk-review/25 bg-risk-review-bg text-risk-review";
  return "border-line bg-page text-muted";
}

/** Live data when sign-in is configured; otherwise (demo mode) the sample-data screen, unchanged. */
export default function SuggestedMatchesPage() {
  const { state } = useSession();
  if (state.status === "unconfigured") return <DemoSuggestedMatches />;
  return <LiveMatches />;
}

function DemoSuggestedMatches() {
  const { matches, demands, respondToMatch } = useApp();

  const suggested = matches.filter((item) => item.status === "suggested");
  const history = matches.filter((item) => item.status !== "suggested");
  const linkedDemand = (match: Match) => demands.find((item) => item.id === match.demandId);

  return (
    <>
      <PageHeader
        title="Suggested matches"
        description="Advisory listings picked by the Matching Agent from open listings and your demands."
        actions={
          <Link href="/recipient/available-food" className={buttonStyles("outline")}>
            Browse all food <ArrowRight className="h-4 w-4" />
          </Link>
        }
      />

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#F0DFA8] bg-warning/60 p-3">
        <p className="flex items-start gap-2 text-small text-[#7A5A0B]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          Accepting an AI suggestion does not reserve food. A suggestion only points you to a listing —
          the quantity is held only when you submit an actual claim from the listing page.
        </p>
      </div>

      <div className="mt-4 space-y-4">
        {suggested.length ? (
          suggested.map((match) => {
            const demand = linkedDemand(match);
            return (
              <SectionCard
                key={match.id}
                title={`${match.foodName} · ${match.score}% match`}
                description={`Suggested listing from ${match.donorName}`}
                action={
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-caption font-semibold ${matchStatusPill(match.status)}`}>
                    <Sparkles className="h-3.5 w-3.5" /> {match.status}
                  </span>
                }
              >
                <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                  <div>
                    <p className="text-caption font-semibold text-ink">Match breakdown</p>
                    <div className="mt-2 space-y-2">
                      {match.breakdown.map((factor) => (
                        <ProgressBar
                          key={factor.label}
                          label={factor.label}
                          value={factor.value}
                          max={100}
                          color="#1F5D3A"
                        />
                      ))}
                    </div>
                    {demand ? (
                      <p className="mt-3 flex items-start gap-2 rounded-xl bg-page p-2.5 text-caption text-muted">
                        <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
                        Matches your open demand {demand.id}: {demand.quantity} {demand.unit} of{" "}
                        {demand.category} food.
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-3 rounded-xl border border-line bg-page p-3">
                    <p className="flex items-center gap-2 text-caption text-muted">
                      <MapPin className="h-4 w-4 text-secondary" /> {match.distanceKm} km away
                    </p>
                    <p className="flex items-center gap-2 text-caption text-muted">
                      <Truck className="h-4 w-4 text-secondary" /> About {match.etaMinutes} minutes by road (estimated)
                    </p>
                    <p className="flex items-start gap-2 text-caption text-muted">
                      <Route className="mt-0.5 h-4 w-4 shrink-0 text-secondary" /> {match.note}
                    </p>
                    <p className="border-t border-line pt-2 text-caption text-muted">
                      Suggested {formatDateTime(match.suggestedAt)} · expires {formatDateTime(match.expiresAt)}.
                      Suggestions expire 15 minutes after creation (approved default); urgent-specific
                      timing is not defined.
                    </p>
                    <div className="grid gap-2">
                      <Link
                        href={`/recipient/food/${match.donationId}`}
                        className={buttonStyles("primary", "md", "w-full")}
                      >
                        Review and claim
                      </Link>
                      <Button variant="outline" onClick={() => respondToMatch(match.id, "declined")}>
                        Dismiss this suggestion
                      </Button>
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-caption text-muted">
                  One active suggestion is kept per listing. Dismissed or expired suggestions can be
                  replaced, and previous suggestions stay in the history below.
                </p>
              </SectionCard>
            );
          })
        ) : (
          <SectionCard bodyClassName="p-4 md:p-6">
            <EmptyState
              icon={Sparkles}
              title="No active suggestions"
              description="The Matching Agent has no open suggestion for you right now. Browse available food or post a demand so it knows what you need."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link href="/recipient/available-food" className={buttonStyles()}>Browse available food</Link>
                  <Link href="/recipient/demand" className={buttonStyles("outline")}>Post a demand</Link>
                </div>
              }
            />
          </SectionCard>
        )}
      </div>

      {history.length ? (
        <div className="mt-6">
          <h2 className="text-h3 text-ink">Suggestion history</h2>
          <p className="mt-1 text-small text-muted">
            Rejected, expired or superseded suggestions are kept for reference and can be replaced by a
            new suggestion for the same listing.
          </p>
          <ul className="mt-3 space-y-2">
            {history.map((match) => (
              <li key={match.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-caption font-semibold ${matchStatusPill(match.status)}`}>
                  <History className="h-3.5 w-3.5" /> {match.status}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-semibold text-ink">
                    {match.foodName} · {match.score}% match
                  </p>
                  <p className="truncate text-caption text-muted">{match.note}</p>
                </div>
                <Link href={`/recipient/food/${match.donationId}`} className="text-caption font-semibold text-primary hover:underline">
                  View listing
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
}
