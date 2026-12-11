"use client";

import { useActionState } from "react";
import { changePassword } from "../actions";
import { Alert, Button, Field, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/actions";

const FIELDS = [
  { name: "currentPassword", label: "Current (temporary) password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Type the new password again", autoComplete: "new-password" },
] as const;

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(changePassword, {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert>{state.error}</Alert>}
      {FIELDS.map((f) => (
        <Field key={f.name} label={f.label} name={f.name} error={state.fieldErrors?.[f.name]}>
          <input
            id={f.name}
            name={f.name}
            type="password"
            autoComplete={f.autoComplete}
            required
            className={inputClass}
            aria-invalid={!!state.fieldErrors?.[f.name]}
          />
        </Field>
      ))}
      <Button type="submit" disabled={pending} className="w-full py-3">
        {pending ? "Saving…" : "Save new password"}
      </Button>
    </form>
  );
}
