"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { Alert, Button, cx } from "@/components/ui";
import type { ActionState } from "@/lib/actions";

/**
 * Form wrapper for server actions: shows errors / success and disables the button while saving.
 * Inputs are uncontrolled (defaultValue); field errors are listed above the button.
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Saving…",
  variant = "primary",
  className,
  resetOnSuccess = false,
  confirm,
  inline = false,
  children,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  submitLabel: string;
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "accent" | "danger";
  className?: string;
  resetOnSuccess?: boolean;
  confirm?: string;
  /** Field and button side by side (for small one-field forms inside tables); messages wrap below. */
  inline?: boolean;
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(action, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok && resetOnSuccess) formRef.current?.reset();
  }, [state, resetOnSuccess]);

  const fieldErrors = Object.entries(state.fieldErrors ?? {}).flatMap(([field, msgs]) =>
    (msgs ?? []).map((m) => `${labelFor(field)}: ${m}`),
  );

  return (
    <form
      ref={formRef}
      action={formAction}
      className={cx(inline ? "flex flex-wrap items-center gap-2 [&>[role]]:basis-full [&>ul]:basis-full" : "flex flex-col gap-3", className)}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {children}
      {state.error && <Alert>{state.error}</Alert>}
      {fieldErrors.length > 0 && (
        <ul className="list-disc pl-5 text-xs font-medium text-danger">
          {fieldErrors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      {state.ok && state.message && <Alert tone="green">{state.message}</Alert>}
      <div>
        <Button type="submit" variant={variant} disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
      </div>
    </form>
  );
}

/** Field names whose automatic label would read badly ("Staff Id"). */
const FIELD_LABELS: Record<string, string> = { staffId: "Staff record", classTeacherId: "Class teacher" };

function labelFor(field: string) {
  if (field === "_") return "Form";
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  return field.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}
