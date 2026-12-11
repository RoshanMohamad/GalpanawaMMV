import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ClassTerm } from "@/lib/exams/sheet";
import { ordinal } from "@/lib/domain/ranking";
import { Footer, GREEN, Header, Signatures, bandsText, styles } from "./common";

/** One student's three-term report card, A4 portrait (Figma 32–33). Missing terms are left blank. */
export function ReportCardPdf({ terms, enrolmentId }: { terms: Partial<Record<1 | 2 | 3, ClassTerm>>; enrolmentId: string }) {
  const base = terms[1] ?? terms[2] ?? terms[3]!;
  const person = base.students.find((s) => s.enrolmentId === enrolmentId)!;
  const subjects = base.subjects.filter((s) => person.subjectIds.includes(s.id));
  const nums = [1, 2, 3] as const;
  const cell = (n: 1 | 2 | 3, subjectId: string) => {
    const c = terms[n]?.cells[enrolmentId]?.[subjectId];
    return !c ? "" : c.absent ? "AB" : String(c.mark);
  };
  const res = (n: 1 | 2 | 3) => terms[n]?.sheet.results.get(enrolmentId);
  const W = { subject: 200, mark: 70, grade: 40 };

  return (
    <Document title={`Report card ${person.admissionNo} ${base.cls.year}`}>
      <Page size="A4" style={styles.page}>
        <Header title="Student Progress Report" subtitle={`Year ${base.cls.year}`} />
        <View style={{ flexDirection: "row", marginBottom: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 12, fontWeight: 700 }}>{person.fullName}</Text>
            <Text style={styles.sub}>Admission no {person.admissionNo}</Text>
          </View>
          <Text style={{ fontSize: 11, fontWeight: 700, color: GREEN }}>Class {base.cls.label}</Text>
        </View>

        <View style={{ flexDirection: "row" }}>
          <Text style={[styles.th, { width: W.subject }]}>Subject</Text>
          {nums.map((n) => (
            <Text key={n} style={[styles.th, { width: W.mark + W.grade, textAlign: "center" }]}>
              Term {n}
            </Text>
          ))}
        </View>
        {subjects.map((s, i) => (
          <View key={s.id} style={{ flexDirection: "row", backgroundColor: i % 2 ? "#f8fafc" : "#fff" }}>
            <Text style={[styles.td, { width: W.subject }]}>{s.name}</Text>
            {nums.map((n) => (
              <View key={n} style={{ flexDirection: "row", width: W.mark + W.grade }}>
                <Text style={[styles.td, { width: W.mark, textAlign: "center" }]}>{cell(n, s.id)}</Text>
                <Text style={[styles.td, { width: W.grade, textAlign: "center", fontWeight: 700 }]}>{res(n)?.grades[s.id] ?? ""}</Text>
              </View>
            ))}
          </View>
        ))}
        {[
          ["Total marks", (n: 1 | 2 | 3) => (res(n)?.entered ? String(res(n)!.total) : "")],
          ["Average", (n: 1 | 2 | 3) => (res(n)?.average != null ? String(res(n)!.average) : "")],
          ["Class position", (n: 1 | 2 | 3) => (res(n)?.rank ? `${ordinal(res(n)!.rank!)} of ${terms[n]!.students.length}` : "")],
        ].map(([label, f]) => (
          <View key={label as string} style={{ flexDirection: "row", backgroundColor: "#eef7fd" }}>
            <Text style={[styles.td, { width: W.subject, fontWeight: 700 }]}>{label as string}</Text>
            {nums.map((n) => (
              <Text key={n} style={[styles.td, { width: W.mark + W.grade, textAlign: "center", fontWeight: 700 }]}>
                {(f as (n: 1 | 2 | 3) => string)(n)}
              </Text>
            ))}
          </View>
        ))}
        <Text style={{ fontSize: 7.5, color: "#64748b", marginTop: 6 }}>
          Grades: {bandsText(base.scale)}. AB = absent.
        </Text>

        <View style={{ marginTop: 18 }}>
          <Text style={{ fontWeight: 700, color: GREEN, marginBottom: 4 }}>Class teacher’s remarks</Text>
          <View style={{ height: 50, borderWidth: 0.8, borderColor: "#94a3b8" }} />
        </View>
        <Signatures labels={["Class Teacher", "Parent / Guardian", "Principal"]} />
        <Footer left={`${person.admissionNo} · ${base.cls.year}`} />
      </Page>
    </Document>
  );
}
