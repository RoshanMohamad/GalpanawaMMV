"use client";

import { useRef, useState } from "react";
import { cx } from "@/components/ui";
import { saveMark, type SaveMarkResult } from "../../actions";

type Row = { total: number; average: number | null; rank: number | null; hasAbsent: boolean; complete: boolean; grades: Record<string, string | null> };
type Status = "dirty" | "saving" | "saved" | "error";

export type GridProps = {
  classId: string;
  term: number;
  locked: boolean;
  canEdit: boolean;
  subjects: { id: string; code: string; name: string }[];
  students: { enrolmentId: string; admissionNo: string; fullName: string; subjectIds: string[] }[];
  initial: Record<string, string>; // `${enrolmentId}|${subjectId}` → "", "AB" or mark
  rows: Record<string, Row>;
  subjectAverages: Record<string, number | null>;
};

const GRADE_TONE: Record<string, string> = { A: "text-brand-green", B: "text-navy", C: "text-ink", S: "text-warn", W: "text-danger" };

/**
 * R-16: spreadsheet-style marks grid. Arrow keys / Enter move between cells, every change autosaves,
 * and rank / average / total always come back from the server (never computed here).
 */
export function MarksGrid(p: GridProps) {
  const [values, setValues] = useState(p.initial);
  const [status, setStatus] = useState<Record<string, Status>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [rows, setRows] = useState(p.rows);
  const [avgs, setAvgs] = useState(p.subjectAverages);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const seq = useRef(0);
  const applied = useRef(0);
  const sent = useRef<Record<string, string>>({ ...p.initial });
  const readOnly = p.locked || !p.canEdit;

  function focusCell(r: number, c: number) {
    const el = document.getElementById(`cell-${r}-${c}`) as HTMLInputElement | null;
    if (el) {
      el.focus();
      el.select();
    }
  }

  async function flush(key: string, enrolmentId: string, subjectId: string, value: string) {
    clearTimeout(timers.current[key]);
    if (sent.current[key] === value) {
      setStatus((s) => ({ ...s, [key]: "saved" }));
      return;
    }
    const mine = ++seq.current;
    setStatus((s) => ({ ...s, [key]: "saving" }));
    let res: SaveMarkResult;
    try {
      res = await saveMark({ classId: p.classId, term: p.term, enrolmentId, subjectId, value });
    } catch {
      res = { ok: false, error: "Could not reach the server. Your entry is still on screen — check the connection." };
    }
    if (!res.ok) {
      setStatus((s) => ({ ...s, [key]: "error" }));
      setErrors((e) => ({ ...e, [key]: res.error }));
      return;
    }
    sent.current[key] = value;
    setErrors((e) => {
      const { [key]: _drop, ...rest } = e;
      void _drop;
      return rest;
    });
    setStatus((s) => ({ ...s, [key]: "saved" }));
    if (mine > applied.current) {
      applied.current = mine;
      setRows(res.rows);
      setAvgs(Object.fromEntries(Object.entries(res.subjects).map(([id, s]) => [id, s.average])));
    }
  }

  function onChange(key: string, enrolmentId: string, subjectId: string, raw: string) {
    const value = /^(ab|a)$/i.test(raw.trim()) ? "AB" : raw.trim();
    setValues((v) => ({ ...v, [key]: value }));
    setStatus((s) => ({ ...s, [key]: "dirty" }));
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => void flush(key, enrolmentId, subjectId, value), 700);
  }

  const incomplete = Object.values(rows).filter((r) => !r.complete).length;

  return (
    <div className="flex flex-col gap-3">
      {p.locked && <p className="rounded-lg bg-warn-soft px-3 py-2 text-sm font-medium text-warn">This term is locked. Marks can only be changed after the Principal unlocks it.</p>}
      <p className="text-xs text-muted" aria-live="polite">
        Type a mark (0–100) or <strong>AB</strong> for absent. Arrow keys and Enter move between cells; changes save automatically. {incomplete > 0 ? `${incomplete} students still have blank cells.` : "All cells are filled."}
      </p>
      <div className="overflow-auto rounded-xl border border-line bg-card">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-navy text-xs text-white">
            <tr>
              <th scope="col" className="sticky left-0 z-20 bg-navy px-3 py-2.5 text-left font-semibold">
                Student
              </th>
              {p.subjects.map((s) => (
                <th key={s.id} scope="col" className="px-2 py-2.5 text-center font-semibold" title={s.name}>
                  {s.code}
                </th>
              ))}
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Total</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Avg</th>
              <th scope="col" className="px-3 py-2.5 text-right font-semibold">Rank</th>
            </tr>
          </thead>
          <tbody>
            {p.students.map((s, r) => {
              const row = rows[s.enrolmentId];
              return (
                <tr key={s.enrolmentId} className="border-t border-line even:bg-page">
                  <th scope="row" className="sticky left-0 z-10 bg-inherit px-3 py-1.5 text-left font-medium">
                    <span className="block max-w-56 truncate">{s.fullName}</span>
                    <span className="font-mono text-[11px] font-normal text-muted">{s.admissionNo}</span>
                  </th>
                  {p.subjects.map((sub, c) => {
                    const key = `${s.enrolmentId}|${sub.id}`;
                    if (!s.subjectIds.includes(sub.id)) return <td key={sub.id} className="bg-line/40 text-center text-muted" aria-label="Not taken">–</td>;
                    const st = status[key];
                    const grade = row?.grades[sub.id];
                    return (
                      <td key={sub.id} className="px-1 py-1 text-center">
                        <input
                          id={`cell-${r}-${c}`}
                          value={values[key] ?? ""}
                          readOnly={readOnly}
                          inputMode="decimal"
                          autoComplete="off"
                          aria-label={`${s.fullName}, ${sub.name}`}
                          aria-invalid={st === "error"}
                          title={errors[key]}
                          onChange={(e) => onChange(key, s.enrolmentId, sub.id, e.target.value)}
                          onBlur={(e) => {
                            if (!readOnly && status[key] === "dirty") void flush(key, s.enrolmentId, sub.id, e.target.value.trim().toUpperCase() === "A" ? "AB" : e.target.value.trim());
                          }}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => {
                            const t = e.currentTarget;
                            if (e.key === "ArrowDown" || e.key === "Enter") {
                              e.preventDefault();
                              focusCell(r + 1, c);
                            } else if (e.key === "ArrowUp") {
                              e.preventDefault();
                              focusCell(r - 1, c);
                            } else if (e.key === "ArrowLeft" && t.selectionStart === 0) {
                              e.preventDefault();
                              focusCell(r, c - 1);
                            } else if (e.key === "ArrowRight" && t.selectionEnd === t.value.length) {
                              e.preventDefault();
                              focusCell(r, c + 1);
                            }
                          }}
                          className={cx(
                            "h-10 w-14 rounded-md border px-1 text-center tabular-nums",
                            st === "error" ? "border-danger bg-danger-soft" : st === "saving" || st === "dirty" ? "border-warn bg-warn-soft" : st === "saved" ? "border-brand-green" : "border-line bg-card",
                            readOnly && "bg-page",
                          )}
                        />
                        {grade && <span className={cx("block text-[10px] font-semibold", GRADE_TONE[grade])}>{grade}</span>}
                      </td>
                    );
                  })}
                  <td className="px-3 text-right font-semibold tabular-nums">{row && row.total > 0 ? row.total : row?.hasAbsent ? 0 : "—"}</td>
                  <td className="px-3 text-right tabular-nums">{row?.average ?? "—"}</td>
                  <td className="px-3 text-right font-bold tabular-nums">
                    {row?.rank ?? "—"}
                    {row?.hasAbsent && <span title="Absent in at least one subject" className="ml-1 text-[10px] font-semibold text-warn">AB</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="border-t-2 border-line bg-sky-soft text-xs font-semibold">
            <tr>
              <th scope="row" className="sticky left-0 bg-sky-soft px-3 py-2 text-left">Class average</th>
              {p.subjects.map((s) => (
                <td key={s.id} className="px-2 py-2 text-center tabular-nums">{avgs[s.id] ?? "—"}</td>
              ))}
              <td colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>
      {Object.values(errors)[0] && (
        <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm font-medium text-danger">
          {Object.values(errors)[0]}
        </p>
      )}
    </div>
  );
}
