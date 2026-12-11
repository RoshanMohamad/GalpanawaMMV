import { inputClass } from "@/components/ui";

/** GET form that keeps other filters as hidden fields. */
export function YearPicker({ years, year, hidden = {}, children }: { years: number[]; year: number; hidden?: Record<string, string>; children?: React.ReactNode }) {
  return (
    <form method="get" className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-xs font-medium">
        Year
        <select name="year" defaultValue={year} className={inputClass}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </label>
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {children}
      <button className="rounded-lg border border-line px-4 py-2.5 text-sm font-semibold">Show</button>
    </form>
  );
}
