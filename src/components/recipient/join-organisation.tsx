"use client";

import { useState } from "react";
import { Building2, Clock } from "lucide-react";
import { useApp } from "@/components/providers/app-provider";
import { useSession } from "@/components/providers/session-provider";
import { ApiErrorNotice } from "@/components/recipient/api-error-notice";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/form";
import { api, ApiError, type JoinableOrganisation } from "@/lib/api";
import { organisationStep } from "@/lib/api/admin";
import { useApiData } from "@/lib/use-api-data";

/** Shown to a recipient who is not in an organisation yet. Everyone else sees nothing. */
export function JoinOrganisation() {
  const { state, retry } = useSession();
  if (state.status !== "signed-in" || state.user.role !== "recipient") return null;
  const step = organisationStep(state.user.memberships);
  if (step === "member") return null;

  if (step === "waiting") {
    return (
      <div role="status" className="card mt-5 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-start gap-2 text-small text-ink">
          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-risk-soon" aria-hidden />
          Your request is waiting for an administrator. You can reserve food once it is approved.
        </p>
        <Button variant="outline" onClick={retry}>
          Check again
        </Button>
      </div>
    );
  }
  const rejected = state.user.memberships.find((item) => item.status === "rejected");
  return <RequestForm rejected={Boolean(rejected)} reason={rejected?.rejection_reason ?? ""} />;
}

function RequestForm({ rejected, reason }: { rejected: boolean; reason: string }) {
  const { notify } = useApp();
  const { retry } = useSession();
  const { data, error, reload } = useApiData<JoinableOrganisation[]>("/organisations/joinable");
  const [choice, setChoice] = useState("");
  const [choiceError, setChoiceError] = useState("");
  const [sendError, setSendError] = useState<ApiError | null>(null);
  const [sending, setSending] = useState(false);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sending) return;
    if (!choice) {
      setChoiceError("Choose an organisation.");
      return;
    }
    setSending(true);
    setSendError(null);
    try {
      await api.post("/memberships", { organisation_id: choice });
      notify("Request sent. An administrator will review it.");
      retry();
    } catch (caught) {
      setSendError(caught instanceof ApiError ? caught : new ApiError("bad_response"));
      setSending(false);
    }
  };

  return (
    <section className="card mt-5 p-4 md:p-6" aria-labelledby="join-organisation">
      <h2 id="join-organisation" className="flex items-center gap-2 font-display text-h3 text-ink">
        <Building2 className="h-5 w-5 text-primary" aria-hidden /> Join your organisation
      </h2>
      <p className="mt-1 text-small text-muted">
        {rejected ? "Your last request was not approved. You can ask again. " : ""}
        Food is reserved for an organisation. Choose yours and an administrator will check your request.
      </p>
      {reason ? (
        <p className="mt-3 break-words rounded-xl bg-risk-review-bg p-3 text-caption text-ink">
          <span className="font-semibold">Reason:</span> {reason}
        </p>
      ) : null}
      {error ? <ApiErrorNotice error={error} onRetry={reload} /> : null}
      {sendError ? <ApiErrorNotice error={sendError} /> : null}
      {data === null ? (
        error ? null : <p role="status" className="mt-4 text-small text-muted">Loading organisations…</p>
      ) : (
        <form onSubmit={send} noValidate className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-start">
          <Field label="Organisation" htmlFor="join-choice" required error={choiceError}>
            <Select
              id="join-choice"
              value={choice}
              onChange={(event) => {
                setChoice(event.target.value);
                setChoiceError("");
              }}
            >
              <option value="">Choose an organisation</option>
              {data.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" loading={sending} className="sm:mt-6">
            Send request
          </Button>
        </form>
      )}
    </section>
  );
}
