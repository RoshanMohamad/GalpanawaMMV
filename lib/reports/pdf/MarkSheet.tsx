import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ClassTerm } from "@/lib/exams/sheet";
import { Footer, GREEN, Header, SKY, Signatures, bandsText, styles } from "./common";

/** R-34: class mark sheet, A4 landscape. Same numbers as the screen (they come from the same server query). */
export function MarkSheetPdf({ data }: { data: ClassTerm }) {
  const { sheet, subjects, students, cells } = data;
  const byId = new Map(students.map((s) => [s.enrolmentId, s]));
  const w = { rank: 30, adm: 92, name: 150, total: 42, avg: 40 };
  const subjW = Math.max(26, Math.min(60, Math.floor((786 - w.rank - w.adm - w.name - w.total - w.avg) / Math.max(1, subjects.length))));

  return (
    <Document title={`Mark sheet ${data.cls.label} ${data.cls.year} term ${data.term.number}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Header title={`Term ${data.term.number} Mark Sheet — Class ${data.cls.label}`} subtitle={`Year ${data.cls.year} · ${students.length} students`} />
        <View fixed style={{ flexDirection: "row" }}>
          <Text style={[styles.th, { width: w.rank }]}>Rank</Text>
          <Text style={[styles.th, { width: w.adm }]}>Adm. no</Text>
          <Text style={[styles.th, { width: w.name }]}>Name</Text>
          {subjects.map((s) => (
            <Text key={s.id} style={[styles.th, { width: subjW, textAlign: "center" }]}>
              {s.code}
            </Text>
          ))}
          <Text style={[styles.th, { width: w.total, textAlign: "right" }]}>Total</Text>
          <Text style={[styles.th, { width: w.avg, textAlign: "right" }]}>Avg</Text>
        </View>
        {sheet.order.map((id, i) => {
          const r = sheet.results.get(id)!;
          const s = byId.get(id)!;
          return (
            <View key={id} style={{ flexDirection: "row", backgroundColor: i % 2 ? "#f8fafc" : "#fff" }} wrap={false}>
              <Text style={[styles.td, { width: w.rank, fontWeight: 700 }]}>{r.rank ?? "–"}</Text>
              <Text style={[styles.td, { width: w.adm }]}>{s.admissionNo}</Text>
              <Text style={[styles.td, { width: w.name }]}>{s.nameWithInitials}</Text>
              {subjects.map((sub) => {
                const c = cells[id]?.[sub.id];
                const sits = s.subjectIds.includes(sub.id);
                return (
                  <Text key={sub.id} style={[styles.td, { width: subjW, textAlign: "center" }]}>
                    {!sits ? "–" : !c ? "" : c.absent ? "AB" : String(c.mark)}
                  </Text>
                );
              })}
              <Text style={[styles.td, { width: w.total, textAlign: "right", fontWeight: 700 }]}>{r.entered ? String(r.total) : ""}</Text>
              <Text style={[styles.td, { width: w.avg, textAlign: "right" }]}>{r.average ?? ""}</Text>
            </View>
          );
        })}

        <View style={{ flexDirection: "row", backgroundColor: SKY, marginTop: 4 }} wrap={false}>
          <Text style={[styles.td, { width: w.rank + w.adm + w.name, fontWeight: 700 }]}>Class average</Text>
          {subjects.map((s) => (
            <Text key={s.id} style={[styles.td, { width: subjW, textAlign: "center", fontWeight: 700 }]}>
              {sheet.subjects[s.id].average ?? ""}
            </Text>
          ))}
        </View>

        <Footer left={`Class ${data.cls.label} · Term ${data.term.number} · ${data.cls.year}`} />
      </Page>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Header title={`Term ${data.term.number} Mark Sheet — Class ${data.cls.label}`} subtitle={`Year ${data.cls.year} · ${students.length} students`} />
        <View wrap={false} style={{ marginTop: 4 }}>
          <Text style={{ fontWeight: 700, color: GREEN, marginBottom: 3 }}>Grade distribution (students who sat the subject)</Text>
          <View style={{ flexDirection: "row" }}>
            <Text style={[styles.th, { width: 110 }]}>Subject</Text>
            <Text style={[styles.th, { width: 36, textAlign: "right" }]}>Sat</Text>
            {sheet.grades.map((g) => (
              <Text key={g} style={[styles.th, { width: 52, textAlign: "right" }]}>
                {g} (n / %)
              </Text>
            ))}
            <Text style={[styles.th, { width: 50, textAlign: "right" }]}>Pass %</Text>
          </View>
          {subjects.map((s) => {
            const st = sheet.subjects[s.id];
            return (
              <View key={s.id} style={{ flexDirection: "row" }}>
                <Text style={[styles.td, { width: 110 }]}>{s.name}</Text>
                <Text style={[styles.td, { width: 36, textAlign: "right" }]}>{st.sat}</Text>
                {sheet.grades.map((g) => (
                  <Text key={g} style={[styles.td, { width: 52, textAlign: "right" }]}>
                    {st.counts[g] ?? 0} / {st.percents[g] ?? 0}
                  </Text>
                ))}
                <Text style={[styles.td, { width: 50, textAlign: "right" }]}>{st.sat ? st.passRate : ""}</Text>
              </View>
            );
          })}
          <Text style={{ fontSize: 7.5, color: "#64748b", marginTop: 3 }}>
            Grade bands {data.cls.year}: {bandsText(data.scale)}. AB = absent; rank by total, ties share a rank.
          </Text>
        </View>
        <Signatures labels={["Class Teacher", "Principal"]} />
        <Footer left={`Class ${data.cls.label} · Term ${data.term.number} · ${data.cls.year}`} />
      </Page>
    </Document>
  );
}
