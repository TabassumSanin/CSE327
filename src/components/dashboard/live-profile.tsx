"use client";

import { Building2, Radio } from "lucide-react";
import { useSession } from "@/components/providers/session-provider";
import { JoinOrganisation } from "@/components/recipient/join-organisation";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { PageHeader, SectionCard } from "@/components/ui/page-header";
import { Avatar, InfoRow } from "@/components/ui/table";

const ROLES: Record<string, string> = { donor: "Donor", recipient: "Recipient", admin: "Administrator" };
const MEMBER_ROLES: Record<string, string> = { owner: "Owner", manager: "Manager", staff: "Staff" };

/** The signed-in person's own account, as the backend returned it (GET /api/v1/me). Read-only. */
export function LiveProfile() {
  const { state } = useSession();
  if (state.status !== "signed-in") return null;
  const { user } = state;

  return (
    <>
      <PageHeader
        title="Profile"
        description="Your account details. Editing is not available yet."
        actions={
          <Badge tone="green">
            <Radio className="h-3.5 w-3.5" aria-hidden /> Live data
          </Badge>
        }
      />
      <JoinOrganisation />
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        <SectionCard title="Account">
          <div className="mb-3 flex items-center gap-3">
            <Avatar name={user.full_name} size="lg" />
            <p className="min-w-0 break-words font-display text-h3 text-ink">{user.full_name}</p>
          </div>
          <dl>
            <InfoRow label="Name" value={user.full_name} />
            <InfoRow label="Role" value={ROLES[user.role]} />
            <InfoRow label="Account status" value={<StatusBadge status={user.account_status} />} />
          </dl>
        </SectionCard>
        <SectionCard title="Organisations">
          {user.memberships.length ? (
            <ul className="divide-y divide-line">
              {user.memberships.map((item) => (
                <li key={item.organisation_id} className="flex items-center gap-3 py-3">
                  <Building2 className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-label font-semibold text-ink">{item.organisation_name || "Organisation not shown"}</p>
                    <p className="text-caption text-muted">{MEMBER_ROLES[item.member_role] ?? item.member_role}</p>
                  </div>
                  {item.status !== "active" ? (
                    <StatusBadge status={item.status} />
                  ) : item.organisation_verified ? (
                    <StatusBadge status="verified" />
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-6 text-small text-muted">
              {user.role === "recipient"
                ? "You are not in an organisation yet."
                : "You are not in an organisation. You can still donate food."}
            </p>
          )}
        </SectionCard>
      </div>
    </>
  );
}
