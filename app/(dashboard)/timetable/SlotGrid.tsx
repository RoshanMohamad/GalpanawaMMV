"use client";

import { useState } from "react";
import { Alert, cx } from "@/components/ui";
import { DAY_NAMES } from "@/lib/domain/timetable";
import { setSlot } from "./actions";

export type Option = { id: string; subject: string; teacher: string; required: number };
type Cell = { assignmentId: string | null; room: string };

/** R-08 / R-10: class timetable. Choosing a lesson saves at once; the server refuses clashes and the cell reverts. */
export function SlotGrid({ classId, days, periods, options, initial, readOnly }: { classId: string; days: number; periods: number; options: Option[]; initial: Record<string, Cell>; readOnly: boolean }) {
  const [cells, setCells] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const placed = (id: string) => Object.values(cells).filter((c) => c.assignmentId === id).length;

  async function change(day: number, period: number, next: Cell) {
    const key = `${day}-${period}`;
    const prev = cells[key] ?? { assignmentId: null, room: "" };
    setCells((c) => ({ ...c, [key]: next }));
    setBusy(key);
    setError(null);
    try {
      const res = await setSlot({ classId, day, period, assignmentId: next.assignmentId, room: next.room });
      if (!res.ok) {
        setCells((c) => ({ ...c, [key]: prev }));
        setError(res.error);
      }
    } catch {
      setCells((c) => ({ ...c, [key]: prev }));
      setError("Could not reach the server. Nothing was changed.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {error && <Alert tone="red">{error}</Alert>}
      {options.length === 0 && !readOnly && <Alert tone="amber">No teachers are assigned to this class yet. Add them under Assignments first.</Alert>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="w-16 bg-sky-soft p-2 text-left text-xs font-semibold text-navy">Period</th>
              {Array.from({ length: days }, (_, d) => (
                <th key={d} className="bg-sky-soft p-2 text-left text-xs font-semibold text-navy">
                  {DAY_NAMES[d + 1]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: periods }, (_, p) => (
              <tr key={p}>
                <th className="border-b border-line p-2 text-left text-xs text-muted">{p + 1}</th>
                {Array.from({ length: days }, (_, d) => {
                  const key = `${d + 1}-${p + 1}`;
                  const cell = cells[key] ?? { assignmentId: null, room: "" };
                  const opt = options.find((o) => o.id === cell.assignmentId);
                  return (
                    <td key={d} className={cx("border-b border-line p-1.5 align-top", busy === key && "opacity-60")}>
                      {readOnly ? (
                        opt ? (
                          <div>
                            <p className="font-semibold">{opt.subject}</p>
                            <p className="text-xs text-muted">
                              {opt.teacher}
                              {cell.room && ` · ${cell.room}`}
                            </p>
                          </div>
                        ) : (
                          <span className="text-muted">—</span>
                        )
                      ) : (
                        <div className="flex flex-col gap-1">
                          <select aria-label={`${DAY_NAMES[d + 1]} period ${p + 1}`} value={cell.assignmentId ?? ""} onChange={(e) => change(d + 1, p + 1, { assignmentId: e.target.value || null, room: e.target.value ? cell.room : "" })} className="w-full rounded-md border border-line bg-card px-1.5 py-1.5 text-xs">
                            <option value="">—</option>
                            {options.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.subject} · {o.teacher}
                              </option>
                            ))}
                          </select>
                          {cell.assignmentId && (
                            <input
                              aria-label="Room"
                              placeholder="Room"
                              defaultValue={cell.room}
                              maxLength={30}
                              onBlur={(e) => e.target.value.trim() !== cell.room && change(d + 1, p + 1, { assignmentId: cell.assignmentId, room: e.target.value.trim() })}
                              className="w-full rounded-md border border-line px-1.5 py-1 text-xs"
                            />
                          )}
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold text-muted">Periods placed this week</p>
        <ul className="flex flex-wrap gap-2 text-xs">
          {options.map((o) => {
            const n = placed(o.id);
            return (
              <li key={o.id} className={cx("rounded-full px-2.5 py-1 font-medium", n === o.required ? "bg-ok-soft text-brand-green" : n > o.required ? "bg-danger-soft text-danger" : "bg-warn-soft text-warn")}>
                {o.subject} · {o.teacher}: {n}/{o.required}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
