import { Document, Page, Text, View } from "@react-pdf/renderer";
import { DAY_NAMES } from "@/lib/domain/timetable";
import { Footer, Header, NAVY, SKY, Signatures, styles } from "./common";

export type PdfCell = { a: string; b?: string };

/** One class or one teacher: days across, periods down (A4 portrait). */
export function TimetablePdf({ title, subtitle, days, periods, cells, note }: { title: string; subtitle: string; days: number; periods: number; cells: Record<string, PdfCell>; note?: string }) {
  const w = (595 - 56 - 36) / days;
  return (
    <Document title={title}>
      <Page size="A4" style={styles.page}>
        <Header title={title} subtitle={subtitle} />
        {note && <Text style={{ marginBottom: 6 }}>{note}</Text>}
        <View style={{ flexDirection: "row" }}>
          <Text style={{ ...styles.th, width: 36 }}>Period</Text>
          {Array.from({ length: days }, (_, d) => (
            <Text key={d} style={{ ...styles.th, width: w }}>
              {DAY_NAMES[d + 1]}
            </Text>
          ))}
        </View>
        {Array.from({ length: periods }, (_, p) => (
          <View key={p} style={{ flexDirection: "row" }} wrap={false}>
            <Text style={{ ...styles.td, width: 36, height: 44, backgroundColor: SKY, fontWeight: 700, color: NAVY }}>{p + 1}</Text>
            {Array.from({ length: days }, (_, d) => {
              const c = cells[`${d + 1}-${p + 1}`];
              return (
                <View key={d} style={{ ...styles.td, width: w, height: 44 }}>
                  {c ? (
                    <>
                      <Text style={{ fontWeight: 700 }}>{c.a}</Text>
                      {c.b && <Text style={{ fontSize: 7.5, color: "#475569" }}>{c.b}</Text>}
                    </>
                  ) : (
                    <Text style={{ color: "#94a3b8" }}>-</Text>
                  )}
                </View>
              );
            })}
          </View>
        ))}
        <Signatures labels={["Prepared by", "Principal"]} />
        <Footer left={title} />
      </Page>
    </Document>
  );
}

/** Whole school: one row per class, one column per day and period (A4 landscape). */
export function MasterPdf({ subtitle, rows, days, periods }: { subtitle: string; rows: { label: string; cells: Record<string, string> }[]; days: number; periods: number }) {
  const labelW = 34;
  const cw = (842 - 40 - labelW) / (days * periods);
  return (
    <Document title="Master timetable">
      <Page size="A4" orientation="landscape" style={{ ...styles.page, paddingHorizontal: 20, paddingTop: 20 }}>
        <Header title="Master timetable" subtitle={subtitle} />
        <View style={{ flexDirection: "row" }}>
          <Text style={{ ...styles.th, width: labelW, fontSize: 7 }}>Class</Text>
          {Array.from({ length: days }, (_, d) => (
            <Text key={d} style={{ ...styles.th, width: cw * periods, fontSize: 7, textAlign: "center", borderLeftWidth: 1, borderLeftColor: "#fff" }}>
              {DAY_NAMES[d + 1]}
            </Text>
          ))}
        </View>
        <View style={{ flexDirection: "row" }}>
          <Text style={{ width: labelW }} />
          {Array.from({ length: days * periods }, (_, i) => (
            <Text key={i} style={{ width: cw, fontSize: 6, textAlign: "center", backgroundColor: SKY, borderLeftWidth: i % periods === 0 ? 1 : 0, borderLeftColor: NAVY }}>
              {(i % periods) + 1}
            </Text>
          ))}
        </View>
        {rows.map((r) => (
          <View key={r.label} style={{ flexDirection: "row" }} wrap={false}>
            <Text style={{ ...styles.td, width: labelW, fontSize: 7, fontWeight: 700 }}>{r.label}</Text>
            {Array.from({ length: days * periods }, (_, i) => {
              const d = Math.floor(i / periods) + 1;
              const p = (i % periods) + 1;
              return (
                <Text key={i} style={{ ...styles.td, width: cw, fontSize: 6, textAlign: "center", padding: 1, borderLeftWidth: p === 1 ? 1 : 0, borderLeftColor: NAVY }}>
                  {r.cells[`${d}-${p}`] ?? ""}
                </Text>
              );
            })}
          </View>
        ))}
        <Footer left="Master timetable - subject codes" />
      </Page>
    </Document>
  );
}
