"use client";

import React, { cloneElement, isValidElement, useId } from "react";
import { cn } from "@/lib/utils";

type FieldProps = {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
};

type ControlProps = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
};

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn("field", className)} {...props} />;
  }
);

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn("field min-h-[104px] resize-y", className)} {...props} />;
});

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <select ref={ref} className={cn("field cursor-pointer pr-8", className)} {...props}>
      {children}
    </select>
  );
});

const NATIVE_CONTROL_TYPES = new Set(["input", "textarea", "select"]);

function isSupportedControl(child: React.ReactElement) {
  if (typeof child.type === "string") return NATIVE_CONTROL_TYPES.has(child.type);
  return child.type === Input || child.type === Textarea || child.type === Select;
}

function mergeDescribedBy(...values: Array<string | undefined>) {
  const tokens = values
    .flatMap((value) => (value ?? "").split(/\s+/))
    .filter(Boolean);
  return Array.from(new Set(tokens)).join(" ") || undefined;
}

export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  children,
  className,
}: FieldProps) {
  const generatedId = useId();
  const childElement = isValidElement<ControlProps>(children) && isSupportedControl(children) ? children : null;
  const childId = childElement?.props.id;
  const controlId = htmlFor ?? childId ?? generatedId;
  const hintId = hint && !error ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const descriptionId = errorId ?? hintId;

  let renderedChildren = children;
  if (childElement) {
    const childProps = childElement.props;
    const describedBy = mergeDescribedBy(childProps["aria-describedby"], descriptionId);
    const nextProps: ControlProps = {};
    const needsAssociation = Boolean(label || descriptionId);

    if (childProps.id === undefined && needsAssociation) {
      nextProps.id = controlId;
    }
    if (describedBy && childProps["aria-describedby"] !== describedBy) {
      nextProps["aria-describedby"] = describedBy;
    }
    if (error && childProps["aria-invalid"] === undefined) {
      nextProps["aria-invalid"] = true;
    }

    if (Object.keys(nextProps).length > 0) {
      renderedChildren = cloneElement(childElement, nextProps);
    }
  }

  return (
    <div className={className}>
      {label ? (
        <label htmlFor={controlId} className="label">
          {label}
          {required ? <span className="ml-1 text-[#B4473D]">*</span> : null}
        </label>
      ) : null}
      {renderedChildren}
      {hint && !error ? (
        <p id={hintId} className="mt-1 text-caption text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="mt-1 text-caption text-[#B4473D]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
