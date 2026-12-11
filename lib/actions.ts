import "server-only";
import { z } from "zod";
import { ForbiddenError } from "@/lib/auth/current-user";

/** Result shape every form server action returns (used with React's useActionState). */
export type ActionState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

export const initialActionState: ActionState = {};

/** Turn a thrown error into a user-facing ActionState without leaking internals. */
export function actionError(err: unknown): ActionState {
  if (err instanceof ForbiddenError) return { error: err.message };
  if (err instanceof z.ZodError) return { error: "Please check the highlighted fields.", fieldErrors: flatten(err) };
  if (err instanceof UserFacingError) return { error: err.message };
  // Unknown error: log type only, never personal data or marks (CLAUDE.md §8).
  console.error("Action failed:", err instanceof Error ? err.name : typeof err);
  return { error: "Something went wrong. Please try again." };
}

/** An error whose message is safe to show the user. */
export class UserFacingError extends Error {}

function flatten(err: z.ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join(".") || "_";
    (out[key] ??= []).push(issue.message);
  }
  return out;
}
