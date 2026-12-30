"use client";

import { useRef, useState } from "react";
import { Ban, Radio, SearchX, UserCheck, Users } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { ROLE_LABELS } from "@/components/providers/session-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { ReasonDialog } from "@/components/ui/reason-dialog";
import { SearchField } from "@/components/ui/search-field";
import { StatCard } from "@/components/ui/stat-card";
import { Avatar } from "@/components/ui/table";
import { api, ApiError, type AdminUser, type AppRole } from "@/lib/api";
import { filterUsers } from "@/lib/api/admin";
import { useApiData } from "@/lib/use-api-data";
import { formatDate } from "@/lib/utils";

const PER_PAGE = 12;

/** Every account, with suspend and reactivate (/api/v1/admin/users). */
export function LiveUsers() {
  const { notify } = useApp();
  const { data, error, reload } = useApiData<AdminUser[]>("/admin/users");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminUser | null>(null);
  const [failure, setFailure] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const users = data ?? [];
  const filtered = filterUsers(users, search, role, status);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const rows = filtered.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const suspending = target?.account_status === "active";

  const change = async (reason: string) => {
    if (!target || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    try {
      await api.post(`/admin/users/${target.id}/${suspending ? "suspend" : "reactivate"}`, { reason });
      notify(suspending ? `${target.full_name} is suspended.` : `${target.full_name} is active again.`);
    } catch (caught) {
      setFailure(caught instanceof ApiError ? caught : new ApiError("bad_response"));
    } finally {
      inFlight.current = false;
      setBusy(false);
      setTarget(null);
      reload();
    }
  };

  return (
    <>
      <PageHeader
        title="Manage Users"
        description="Every account on the platform. Suspending stops sign-in and cancels that person's open food and reservations."
        actions={<Badge tone="green"><Radio className="h-3.5 w-3.5" aria-hidden /> Live data</Badge>}
      />
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {failure ? <ApiErrorNotice error={failure} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-5 text-small text-muted">Loading users…</p>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-3 gap-3">
            <StatCard label="Users" value={users.length} icon={Users} />
            <StatCard label="Active" value={users.filter((user) => user.account_status === "active").length} icon={UserCheck} />
            <StatCard label="Suspended" value={users.filter((user) => user.account_status === "suspended").length} icon={Ban} tone="amber" />
          </div>
          <div className="card mt-4 grid gap-2 p-3 md:grid-cols-[1fr_auto_auto] md:p-4">
            <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="Search name or organisation..." ariaLabel="Search users" />
            <Select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} aria-label="Filter by role" className="md:w-40">
              <option value="all">All roles</option>
              {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </Select>
            <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} aria-label="Filter by status" className="md:w-40">
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </Select>
          </div>
          {rows.length === 0 ? (
            <div className="mt-4"><EmptyState icon={SearchX} title="No users found" description="Try another name, role or status." /></div>
          ) : (
            <>
              <ul className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {rows.map((user) => (
                  <li key={user.id} className="card flex flex-col p-4">
                    <div className="flex items-start gap-3">
                      <Avatar name={user.full_name} />
                      <div className="min-w-0 flex-1">
                        <h2 className="break-words text-label font-semibold text-ink">{user.full_name}</h2>
                        <p className="break-words text-caption text-muted">
                          {ROLE_LABELS[user.role as AppRole] ?? user.role}
                          {user.organisations ? ` · ${user.organisations}` : ""}
                        </p>
                        <p className="text-caption text-muted">Joined {formatDate(user.created_at)}</p>
                      </div>
                      <StatusBadge
                        status={user.account_status === "active" ? "active" : "rejected"}
                        label={user.account_status === "active" ? "Active" : user.account_status === "suspended" ? "Suspended" : "Deactivated"}
                      />
                    </div>
                    {user.role !== "admin" && user.account_status !== "deactivated" ? (
                      <div className="mt-auto pt-3">
                        <Button size="sm" variant="outline" onClick={() => { setFailure(null); setTarget(user); }}>
                          {user.account_status === "active" ? "Suspend" : "Reactivate"}
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
            </>
          )}
        </>
      )}
      {target ? (
        <ReasonDialog
          title={suspending ? `Suspend ${target.full_name}?` : `Reactivate ${target.full_name}?`}
          description={
            suspending
              ? "They cannot use the platform, and their open listings, reservations and demands are cancelled."
              : "They can use the platform again. Cancelled listings and reservations do not come back."
          }
          confirmLabel={suspending ? "Suspend" : "Reactivate"}
          danger={suspending}
          busy={busy}
          onClose={() => setTarget(null)}
          onConfirm={(reason) => void change(reason)}
        />
      ) : null}
    </>
  );
}
