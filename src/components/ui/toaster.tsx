"use client";

import { useEffect, useRef, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";

const styles = {
  success: "border-[#B9E3C7] bg-success text-[#1D6A3E]",
  error: "border-[#F2C5C1] bg-error text-[#8C2F27]",
  info: "border-[#C6DAF4] bg-info text-[#23548C]",
};

const icons = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
};

export function Toaster() {
  const { toasts, dismissToast } = useApp();
  const seenIds = useRef<Set<number>>(new Set());
  const [politeAnnouncement, setPoliteAnnouncement] = useState("");
  const [assertiveAnnouncement, setAssertiveAnnouncement] = useState("");

  useEffect(() => {
    const added = toasts.filter((toast) => !seenIds.current.has(toast.id));
    for (const toast of toasts) {
      seenIds.current.add(toast.id);
    }
    if (added.length === 0) return;

    const latestAdded = added[added.length - 1];
    const setAnnouncement =
      latestAdded.variant === "error" ? setAssertiveAnnouncement : setPoliteAnnouncement;
    setAnnouncement("");
    const timer = window.setTimeout(() => {
      setAnnouncement(latestAdded.message);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  return (
    <>
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {politeAnnouncement}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertiveAnnouncement}
      </div>
      {toasts.length > 0 ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6 md:left-auto md:right-6 md:items-end">
          {toasts.map((toast) => {
            const Icon = icons[toast.variant];
            return (
              <div
                key={toast.id}
                className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-soft animate-fade-up ${styles[toast.variant]}`}
              >
                <Icon className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="flex-1 text-small">{toast.message}</p>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded-md p-0.5 opacity-70 hover:opacity-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}
    </>
  );
}