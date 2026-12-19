"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { MAX_REASON_LENGTH } from "@/lib/api/claims";

/** Asks for the written reason that some actions need. Mount it only while it is open. */
export function ReasonDialog({
  title,
  description,
  confirmLabel,
  danger = true,
  busy,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const text = reason.trim();
    if (text) onConfirm(text);
    else setError("Enter a reason.");
  };

  return (
    <Modal open onClose={() => { if (!busy) onClose(); }} title={title} description={description}>
      <form onSubmit={submit} noValidate>
        <Field label="Reason" htmlFor="action-reason" required error={error} hint={`Up to ${MAX_REASON_LENGTH} characters`}>
          <Textarea
            id="action-reason"
            value={reason}
            maxLength={MAX_REASON_LENGTH}
            onChange={(event) => { setReason(event.target.value); setError(""); }}
          />
        </Field>
        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={onClose} disabled={busy}>Go back</Button>
          <Button type="submit" variant={danger ? "danger" : "primary"} loading={busy}>{confirmLabel}</Button>
        </div>
      </form>
    </Modal>
  );
}
