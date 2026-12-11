"use client";

import { useActionState } from "react";
import { Alert, Button, Table, inputClass } from "@/components/ui";
import { importStudents, type ImportState } from "./actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importStudents, {});
  const report = state.report;
  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="file" name="file" accept=".xlsx" required className={inputClass} aria-label="Filled Excel template" />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="dryRun" defaultChecked className="h-4 w-4" />
        Check only — validate the file but do not save anything
      </label>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Working…" : "Run"}
        </Button>
      </div>
      {state.error && <Alert>{state.error}</Alert>}
      {state.ok && state.message && <Alert tone={report?.problems.length ? "amber" : "green"}>{state.message}</Alert>}
      {report && report.problems.length > 0 && (
        <Table head={["Excel row", "Admission no", "Problems"]}>
          {report.problems.slice(0, 200).map((p) => (
            <tr key={p.row}>
              <td>{p.row}</td>
              <td className="font-mono text-xs">{p.admissionNo || "—"}</td>
              <td>
                <ul className="list-disc pl-4">
                  {p.messages.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </td>
            </tr>
          ))}
        </Table>
      )}
      {report && report.problems.length > 200 && <p className="text-xs text-muted">Showing the first 200 of {report.problems.length} problem rows.</p>}
    </form>
  );
}
