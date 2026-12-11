import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ClassPeriod } from "@/lib/attendance/queries";
import { dayLabel, registerCell } from "@/lib/domain/attendanceRegister";
import { Footer, Header, Signatures, styles } from "./common";

/** Monthly register: students down, school days across (A4 landscape). Blank = no register submitted that day. */
export function AttendanceRegisterPdf({ data, label }: { data: ClassPeriod; label: string }) {
  const marked = new Set(data.markedDays);
  const days = data.schoolDays;
  const dayW = Math.max(14, Math.min(20, Math.floor(480 / Math.max(days.length, 1))));
  const cell = (w: number, extra = {}) => ({ ...styles.td, width: w, padding: 2, textAlign: "center" as const, ...extra });
  return (
    <Document title={`Register ${data.cls.label} ${label}`}>
      <Page size="A4" orientation="landscape" style={styles.page}>
        <Header title={`Attendance register — Class ${data.cls.label}`} subtitle={label} />
        <Text style={{ marginBottom: 4 }}>P present · L late · A absent · blank = register not submitted</Text>
        <View style={{ flexDirection: "row" }} fixed>
          <Text style={{ ...styles.th, width: 20, padding: 2 }}>#</Text>
          <Text style={{ ...styles.th, width: 150, padding: 2 }}>Student</Text>
          {days.map((d) => (
            <Text key={d} style={{ ...styles.th, width: dayW, padding: 2, textAlign: "center" }}>
              {dayLabel(d)}
            </Text>
          ))}
          <Text style={{ ...styles.th, width: 24, padding: 2, textAlign: "center" }}>A</Text>
          <Text style={{ ...styles.th, width: 24, padding: 2, textAlign: "center" }}>L</Text>
        </View>
        {data.students.map((s, i) => (
          <View key={s.enrolmentId} style={{ flexDirection: "row" }} wrap={false}>
            <Text style={cell(20, { textAlign: "left" })}>{i + 1}</Text>
            <Text style={cell(150, { textAlign: "left" })}>{s.fullName}</Text>
            {days.map((d) => {
              const c = registerCell(d, marked, s.byDay);
              return (
                <Text key={d} style={cell(dayW, c === "A" ? { color: "#B91C1C", fontWeight: 700 } : c === "L" ? { color: "#B45309" } : {})}>
                  {c}
                </Text>
              );
            })}
            <Text style={cell(24)}>{s.summary.absent}</Text>
            <Text style={cell(24)}>{s.summary.late}</Text>
          </View>
        ))}
        <Signatures labels={["Class Teacher", "Principal"]} />
        <Footer left={`Register ${data.cls.label} · ${label}`} />
      </Page>
    </Document>
  );
}
