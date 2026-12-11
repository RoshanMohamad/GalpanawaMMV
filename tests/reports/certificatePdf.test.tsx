import { renderToBuffer } from "@react-pdf/renderer";
import { describe, expect, it } from "vitest";
import { CertificatePdf } from "@/lib/reports/pdf/Certificate";

const data = { fullName: "Mohamed Rizwan Fathima Rizna", nameWithInitials: "M. R. F. Rizna", admissionNo: "A-1", dob: "2008-03-12", admissionDate: "2013-01-07", leavingDate: "2024-12-15", leavingReason: "Transferred", lastClass: "11-A", schoolPeriod: "11 years 11 months", conduct: "Good", remarks: null, purpose: null, activities: [] };

describe("certificate PDF", () => {
  it("renders signed and draft copies", async () => {
    const signed = await renderToBuffer(<CertificatePdf kind="LEAVING" serialNo="LC-2026-0001" data={data} signed issuedDate={new Date("2026-12-11")} />);
    const draft = await renderToBuffer(<CertificatePdf kind="CHARACTER" serialNo="CC-2026-0001" data={{ ...data, leavingDate: null, leavingReason: null, activities: ["Football (Zonal)"], purpose: "Visa" }} signed={false} issuedDate={null} />);
    expect(signed.subarray(0, 4).toString()).toBe("%PDF");
    expect(draft.subarray(0, 4).toString()).toBe("%PDF");
  });
});
