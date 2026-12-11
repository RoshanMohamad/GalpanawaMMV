import fs from "node:fs";
import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { MasterPdf, TimetablePdf } from "@/lib/reports/pdf/Timetable";

const out = process.env.PDF_OUT;

describe("timetable PDFs", () => {
  it("renders a class/teacher timetable", async () => {
    const buf = await renderToBuffer(<TimetablePdf title="Class timetable 1-A" subtitle="2026" days={5} periods={8} note="Class teacher: Test" cells={{ "1-1": { a: "Mathematics", b: "A. N. Hameed / R1" }, "3-4": { a: "English", b: "A. I. Rahuman" } }} />);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    if (out) fs.writeFileSync(`${out}/class.pdf`, buf);
  });
  it("renders the landscape master timetable", async () => {
    const rows = Array.from({ length: 28 }, (_, i) => ({ label: `${Math.floor(i / 2) + 1}-${i % 2 ? "B" : "A"}`, cells: { "1-1": "MATH", "2-3": "ENG", "5-8": "ICT" } }));
    const buf = await renderToBuffer(<MasterPdf subtitle="2026" rows={rows} days={5} periods={8} />);
    expect(buf.subarray(0, 4).toString()).toBe("%PDF");
    if (out) fs.writeFileSync(`${out}/master.pdf`, buf);
  });
});
