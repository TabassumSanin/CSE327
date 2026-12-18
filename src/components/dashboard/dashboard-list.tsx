import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { SectionCard } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/badge";

export interface DashboardRow {
  id: string;
  title: string;
  detail: string;
  href: string;
  status?: { badge: string; label: string };
}

/** A short list on a live dashboard, with a link to the full page. */
export function DashboardList({
  title,
  description,
  viewAllHref,
  viewAllLabel = "View all",
  rows,
  emptyText,
}: {
  title: string;
  description: string;
  viewAllHref: string;
  viewAllLabel?: string;
  rows: DashboardRow[];
  emptyText: string;
}) {
  return (
    <SectionCard
      title={title}
      description={description}
      action={
        <Link href={viewAllHref} aria-label={`${viewAllLabel}: ${title}`} className="inline-flex items-center gap-1 text-caption font-semibold text-primary hover:underline">
          {viewAllLabel} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </Link>
      }
      bodyClassName="p-0 md:p-0"
    >
      {rows.length ? (
        <ul className="divide-y divide-line">
          {rows.map((row) => (
            <li key={row.id}>
              <Link href={row.href} className="flex items-center gap-3 p-4 transition hover:bg-[#FAFCFA]">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-label font-semibold text-ink">{row.title}</p>
                  <p className="truncate text-caption text-muted">{row.detail}</p>
                </div>
                {row.status ? <StatusBadge status={row.status.badge} label={row.status.label} /> : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="p-6 text-center text-small text-muted">{emptyText}</p>
      )}
    </SectionCard>
  );
}
