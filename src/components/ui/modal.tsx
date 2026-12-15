"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function isFocusable(element: HTMLElement) {
  if (element.hasAttribute("disabled") || element.getAttribute("aria-hidden") === "true") return false;
  if (element.closest('[aria-hidden="true"], [inert]')) return false;
  if (element.tabIndex < 0) return false;
  const style = window.getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden") return false;
  return element.getClientRects().length > 0;
}

function getFocusable(container: HTMLElement) {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(isFocusable);
}

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const restoreFrameRef = useRef(0);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open || typeof document === "undefined") return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (restoreFrameRef.current) {
      window.cancelAnimationFrame(restoreFrameRef.current);
      restoreFrameRef.current = 0;
    }

    const previouslyFocused =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    let cleanedUp = false;
    let frame = 0;

    const focusInitial = () => {
      frame = 0;
      if (cleanedUp) return;
      const focusable = getFocusable(dialog);
      const target = focusable[0] ?? closeButtonRef.current ?? dialog;
      target.focus({ preventScroll: true });
    };

    frame = window.requestAnimationFrame(focusInitial);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = getFocusable(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement instanceof HTMLElement ? document.activeElement : null;

      if (event.shiftKey) {
        if (!active || active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
        return;
      }

      if (active === last) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (!active || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      cleanedUp = true;
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previouslyFocused && previouslyFocused.isConnected && previouslyFocused !== document.body) {
        if (restoreFrameRef.current) window.cancelAnimationFrame(restoreFrameRef.current);
        restoreFrameRef.current = window.requestAnimationFrame(() => {
          restoreFrameRef.current = 0;
          if (dialog.isConnected) return;
          if (previouslyFocused.isConnected) {
            previouslyFocused.focus({ preventScroll: true });
          }
        });
      }
    };
  }, [open]);

  if (!open) return null;

  const sizes = { sm: "max-w-md", md: "max-w-lg", lg: "max-w-2xl" };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 md:items-center md:p-6">
      <div
        className="absolute inset-0 bg-[#1B2C23]/50 backdrop-blur-[2px]"
        onClick={() => onCloseRef.current()}
        aria-hidden
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={cn(
          "relative z-10 max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white shadow-soft animate-fade-up md:rounded-2xl",
          sizes[size]
        )}
      >
        <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-line bg-white px-4 py-4 md:px-6">
          <div>
            <h2 id={titleId} className="text-h3 text-ink">{title}</h2>
            {description ? <p id={descriptionId} className="mt-1 text-small text-muted">{description}</p> : null}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={() => onCloseRef.current()}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-muted transition hover:bg-lightgreen hover:text-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-4 py-4 md:px-6">{children}</div>
        {footer ? (
          <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t border-line bg-white px-4 py-4 sm:flex-row sm:justify-end md:px-6">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "primary",
  icon,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "primary" | "danger" | "secondary";
  icon?: React.ReactNode;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} size="sm">
      <div className="flex gap-3">
        {icon ? <div className="mt-0.5 shrink-0">{icon}</div> : null}
        <p className="text-small text-muted">{description}</p>
      </div>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 items-center justify-center rounded-xl border border-line bg-white px-4 text-btn text-ink transition hover:border-secondary"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={cn(
            "inline-flex h-10 items-center justify-center rounded-xl px-4 text-btn text-white transition",
            variant === "danger"
              ? "bg-[#B4473D] hover:bg-[#9d3c33]"
              : "bg-primary hover:bg-[#1d4c39]"
          )}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
