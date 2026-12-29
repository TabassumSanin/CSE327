import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  ClipboardCheck,
  HeartHandshake,
  PackageCheck,
  Sparkles,
  Truck,
  UserCheck,
} from "lucide-react";
import { buttonStyles } from "@/components/ui/button";
import {
  ProcessTimeline,
  type ProcessStep,
} from "@/components/how-it-works/process-timeline";
import {
  ReservationStepper,
  type ReservationStage,
} from "@/components/how-it-works/reservation-stepper";

export const metadata = { title: "Smart Food Waste Exchange Platform" };

const steps: ProcessStep[] = [
  {
    icon: HeartHandshake,
    stage: "Donation",
    title: "Donors share surplus food",
    description:
      "A donor lists the food with its quantity, preparation time, safe time, storage, allergens and pickup details.",
    details: ["Food and quantity details", "Storage and allergen information", "Pickup instructions"],
  },
  {
    icon: ClipboardCheck,
    stage: "Safety",
    title: "Rules and an administrator check the food",
    description:
      "Fixed rules limit the safe time for each food type and require allergen information. An administrator then approves or rejects every listing.",
    details: ["Safe-time limit by food type", "Temperature required for cold food", "An administrator reviews every listing"],
  },
  {
    icon: Sparkles,
    stage: "Matching",
    title: "Fixed rules suggest food to recipients",
    description:
      "A recipient posts a demand and sees approved food that fits it. The score uses time left, quantity, dietary needs and urgency, not AI. Distance is not included yet. A suggestion never reserves food.",
    details: ["Same food category", "Clear score for each suggestion", "Only a reservation holds the food"],
  },
  {
    icon: Truck,
    stage: "Collection",
    title: "Recipients confirm and collect",
    description:
      "A recipient reserves food and confirms within a short time. They then see the pickup address and get a code. The donor enters the code when the food is collected.",
    details: ["Limited time to confirm", "Pickup address and code", "The donor confirms the handover"],
  },
];

const reservationStages: ReservationStage[] = [
  {
    icon: Sparkles,
    status: "Provisional",
    title: "Provisional reservation",
    description: "The recipient's request holds the food for a short time.",
  },
  {
    icon: BellRing,
    status: "Awaiting reply",
    title: "Awaiting confirmation",
    description: "The recipient confirms or cancels before the hold ends.",
  },
  {
    icon: Truck,
    status: "Confirmed",
    title: "Ready for pickup",
    description: "The recipient sees the pickup address and gets a pickup code.",
  },
  {
    icon: PackageCheck,
    status: "Completed",
    title: "Completed",
    description:
      "The donor enters the pickup code, and the collected quantity is recorded.",
  },
];

const roles = [
  {
    icon: UserCheck,
    title: "For donors",
    description:
      "List surplus food, follow its review and reservations, and see your history.",
  },
  {
    icon: HeartHandshake,
    title: "For recipients",
    description:
      "Browse approved food, post a demand, see suggestions, and collect reserved food.",
  },
  {
    icon: ClipboardCheck,
    title: "For administrators",
    description:
      "Review every listing, approve requests to join organisations, manage users, and see reports.",
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <section className="border-b border-line bg-white">
        <div className="container-page py-12 md:py-16">
          <div className="max-w-3xl">
            <p className="text-caption font-semibold text-secondary">How it works</p>
            <h1 className="mt-3 text-[36px] font-bold leading-[1.1] tracking-tight text-ink sm:text-[46px] lg:text-[52px]">
              From surplus food to a confirmed collection.
            </h1>
            <p className="mt-4 max-w-2xl text-body text-muted">
              Every donation follows a clear review and reservation process. Recipients only see approved,
              available food, and only collected food counts as redistributed.
            </p>
            <Link href="/register" className={buttonStyles("primary", "lg", "mt-7")}>
              Create an account <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <ol
            className="mt-10 grid gap-3 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-4"
            aria-label="Process stages"
          >
            {steps.map((step, index) => (
              <li key={step.stage} className="flex items-center gap-3">
                <span className="text-caption font-semibold text-secondary">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="text-label font-medium text-ink">{step.stage}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="container-page py-12 md:py-16">
        <div className="grid gap-9 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-14">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <p className="text-caption font-semibold text-secondary">The donation journey</p>
            <h2 className="mt-1 text-h1 text-ink">Four stages, from donation to collection</h2>
            <p className="mt-2 text-small text-muted">
              Donors, recipients and administrators can follow each stage.
            </p>
          </div>

          <ProcessTimeline steps={steps} />
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="container-page py-12 md:py-16">
          <div className="max-w-2xl">
            <p className="text-caption font-semibold text-secondary">Reservation flow</p>
            <h2 className="mt-1 text-h1 text-ink">A hold is not a guarantee</h2>
            <p className="mt-2 text-small text-muted">
              A new reservation holds the food only for a short time. The recipient must confirm it before
              the hold ends.
            </p>
          </div>

          <ReservationStepper stages={reservationStages} className="mt-8" />

          <div className="mt-6 rounded-2xl border border-[#F0DFA8] bg-warning/50 p-4 text-small text-[#6F530C] md:p-5">
            <strong className="font-semibold text-[#7A5A0B]">Cancelled or expired?</strong> The food
            becomes available to other recipients if it is still safe. If a recipient takes only part of
            a donation, another recipient can reserve the rest after that pickup.
          </div>
        </div>
      </section>

      <section className="container-page py-12 md:py-16">
        <div className="max-w-2xl">
          <p className="text-caption font-semibold text-secondary">Responsibilities</p>
          <h2 className="mt-1 text-h1 text-ink">Who does what</h2>
          <p className="mt-2 text-small text-muted">
            Each participant has a clear role in keeping the exchange safe, fair, and accountable.
          </p>
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-card">
          {roles.map((role, index) => {
            const Icon = role.icon;
            return (
              <div
                key={role.title}
                className={`grid gap-3 px-5 py-5 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-start ${
                  index > 0 ? "border-t border-line" : ""
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="grid h-9 w-9 place-items-center rounded-xl bg-lightgreen text-primary">
                    <Icon className="h-4 w-4" aria-hidden />
                  </span>
                  <h3 className="text-h3 text-ink">{role.title}</h3>
                </div>
                <p className="text-small text-muted">{role.description}</p>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
