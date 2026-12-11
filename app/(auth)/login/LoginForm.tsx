"use client";

import { useActionState } from "react";
import { login } from "../actions";
import { Alert, Button, Field, inputClass } from "@/components/ui";
import type { ActionState } from "@/lib/actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(login, {});
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert>{state.error}</Alert>}
      <Field label="Username" name="username" error={state.fieldErrors?.username}>
        <input
          id="username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          placeholder="e.g. clerk.fathima"
          className={inputClass}
          aria-invalid={!!state.fieldErrors?.username}
        />
      </Field>
      <Field label="Password" name="password" error={state.fieldErrors?.password}>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
          aria-invalid={!!state.fieldErrors?.password}
        />
      </Field>
      <Button type="submit" disabled={pending} className="w-full py-3">
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-center text-xs text-muted">Forgot your password? Ask the Principal to reset it.</p>
    </form>
  );
}
