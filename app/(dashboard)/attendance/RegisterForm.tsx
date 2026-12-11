"use client";

import { useState } from "react";
import { Alert, cx } from "@/components/ui";
import { saveRegister } from "./actions";

type Status = "PRESENT" | "ABSENT" | "LATE";
type Student = { enrolmentId: string; admissionNo: string; fullName: string; status: Status };

const BUTTONS: { value: Status; label: string; active: string }[] = [
  { value: "PRESENT", label: "Present", active: "bg-brand-green text-white border-brand-green" },
  { value: "LATE", label: "Late", active: "bg-warn text-white border-warn" },
  { value: "ABSENT", label: "Absent", active: "bg-danger text-white border-danger" },
];

/**
 * R-12: everyone starts Present; tap Late or Absent for the exceptions, then submit.
 * Big targets for phones. Only the exceptions are sent; the server stores nothing for present students.
 */
export function RegisterForm({ classId, date, students, readOnly, submittedNote }: { classId: string; date: string; students: Student[]; readOnly: boolean; submittedNote: string | null }) {
  const [state, setState] = useState<Record<string, Status>>(() => Object.fromEntries(students.map((s) => [s.enrolmentId, s.status])));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [dirty, setDirty] = useState(false);

  const count = (s: Status) => Object.values(state).filter((x) => x === s).length;

  async function submit() {
    setBusy(true);
    setMsg(null);
    const exceptions: Record<string, "ABSENT" | "LATE"> = {};
    for (const [id, st] of Object.entries(state)) if (st !== "PRESENT") exceptions[id] = st;
    try {
      const res = await saveRegister({ classId, date, exceptions });
      if (res.ok) {
        setMsg({ ok: true, text: `Saved: ${res.present} present, ${res.late} late, ${res.absent} absent.` });
        setDirty(false);
      } else setMsg({ ok: false, text: res.error });
    } catch {
      setMsg({ ok: false, text: "Could not reach the server. Nothing was saved — check the connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 pb-24">
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <Counter label="Present" n={count("PRESENT")} tone="text-brand-green" />
        <Counter label="Late" n={count("LATE")} tone="text-warn" />
        <Counter label="Absent" n={count("ABSENT")} tone="text-danger" />
      </div>
      {submittedNote && !dirty && <p className="text-xs text-muted">{submittedNote}</p>}
      {!readOnly && (
        <button
          type="button"
          className="self-start rounded-lg border border-line px-3 py-2 text-xs font-semibold hover:bg-page"
          onClick={() => {
            setState(Object.fromEntries(students.map((s) => [s.enrolmentId, "PRESENT"])));
            setDirty(true);
          }}
        >
          Reset everyone to present
        </button>
      )}
      <ul className="divide-y divide-line rounded-xl border border-line bg-card">
        {students.map((s, i) => (
          <li key={s.enrolmentId} className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap">
            <span className="w-6 text-xs text-muted tabular-nums">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{s.fullName}</span>
              <span className="font-mono text-[11px] text-muted">{s.admissionNo}</span>
            </span>
            <div role="radiogroup" aria-label={`Attendance for ${s.fullName}`} className="flex w-full gap-1.5 sm:w-auto">
              {BUTTONS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  role="radio"
                  aria-checked={state[s.enrolmentId] === b.value}
                  disabled={readOnly}
                  onClick={() => {
                    setState((p) => ({ ...p, [s.enrolmentId]: b.value }));
                    setDirty(true);
                    setMsg(null);
                  }}
                  className={cx("h-11 flex-1 rounded-lg border px-3 text-sm font-semibold sm:w-20 sm:flex-none", state[s.enrolmentId] === b.value ? b.active : "border-line bg-card text-muted hover:bg-page", readOnly && "opacity-60")}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>

      {!readOnly && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-card p-3 shadow-[0_-2px_8px_rgba(0,0,0,0.06)] md:left-64">
          <div className="mx-auto flex max-w-3xl flex-col gap-2">
            {msg && <Alert tone={msg.ok ? "green" : "red"}>{msg.text}</Alert>}
            <button type="button" onClick={submit} disabled={busy} className="h-12 rounded-lg bg-navy text-base font-semibold text-white hover:bg-navy-dark disabled:opacity-50">
              {busy ? "Saving…" : dirty || !submittedNote ? "Submit register" : "Submit again"}
            </button>
          </div>
        </div>
      )}
      {readOnly && <p className="text-sm text-muted">This register can only be changed by the Admin Clerk or Principal.</p>}
    </div>
  );
}

function Counter({ label, n, tone }: { label: string; n: number; tone: string }) {
  return (
    <div className="rounded-xl border border-line bg-card py-2">
      <p className={cx("text-2xl font-bold tabular-nums", tone)}>{n}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
