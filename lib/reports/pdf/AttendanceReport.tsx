import { Document, Page, Text, View } from "@react-pdf/renderer";
import type { ClassPeriod } from "@/lib/attendance/queries";
import { Footer, Header, Signatures, styles } from "./common";

const cols = [22, 80, 230, 55, 55, 45, 50, 60];

export function AttendanceReportPdf({ data, label }: { data: ClassPeriod; label: string }) {
  const cell = (i: number, extra = {}) => ({ ...styles.td, width: cols[i], ...extra });
  return (
    <Document title={`Attendance ${data.cls.label} ${label}`}>
      <Page size="A4" style={styles.page}>
        <Header title={`Attendance report — Class ${data.cls.label}`} subtitle={label} />
        <Text style={{ marginBottom: 6 }}>
          School days with a register: {data.markedDays.length} of {data.schoolDays.length}. Class attendance: {data.overall.percent ?? "-"}%.
        </Text>
        <View style={{ flexDirection: "row" }} fixed>
          {["#", "Admission no", "Student", "Days", "Present", "Late", "Absent", "Attend. %"].map((h, i) => (
            <Text key={h} style={{ ...styles.th, width: cols[i] }}>
              {h}
            </Text>
          ))}
        </View>
        {data.students.map((s, i) => (
          <View key={s.enrolmentId} style={{ flexDirection: "row" }} wrap={false}>
            <Text style={cell(0)}>{i + 1}</Text>
            <Text style={cell(1)}>{s.admissionNo}</Text>
            <Text style={cell(2)}>{s.fullName}</Text>
            <Text style={cell(3)}>{s.summary.schoolDays}</Text>
            <Text style={cell(4)}>{s.summary.present}</Text>
            <Text style={cell(5)}>{s.summary.late}</Text>
            <Text style={cell(6)}>{s.summary.absent}</Text>
            <Text style={cell(7)}>{s.summary.percent ?? "-"}</Text>
          </View>
        ))}
        <Signatures labels={["Class Teacher", "Principal"]} />
        <Footer left={`Attendance ${data.cls.label} · ${label}`} />
      </Page>
    </Document>
  );
}
