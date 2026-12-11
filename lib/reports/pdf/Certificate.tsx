import { Document, Page, Text, View } from "@react-pdf/renderer";
import { CERT_LABEL, certificateParagraphs, type CertKind, type CertificateData } from "@/lib/domain/certificates";
import { formatDate } from "@/lib/domain/dates";
import { Footer, Header, NAVY, styles } from "./common";

/** One certificate, A4 portrait. Unsigned ones carry a clear "not valid" banner. */
export function CertificatePdf({ kind, serialNo, data, signed, issuedDate }: { kind: CertKind; serialNo: string; data: CertificateData; signed: boolean; issuedDate: Date | null }) {
  const paragraphs = certificateParagraphs(kind, data);
  return (
    <Document title={`${CERT_LABEL[kind]} ${serialNo}`}>
      <Page size="A4" style={{ ...styles.page, paddingHorizontal: 56 }}>
        <Header title={CERT_LABEL[kind]} subtitle={`Serial No. ${serialNo}`} />
        {!signed && (
          <Text style={{ textAlign: "center", color: "#b91c1c", fontWeight: 700, fontSize: 11, marginBottom: 10, borderWidth: 1, borderColor: "#b91c1c", padding: 4 }}>DRAFT - NOT VALID UNTIL SIGNED BY THE PRINCIPAL</Text>
        )}
        <Text style={{ textAlign: "center", fontSize: 18, fontWeight: 700, color: NAVY, marginTop: 14, marginBottom: 22, letterSpacing: 1 }}>{CERT_LABEL[kind].toUpperCase()}</Text>
        <View style={{ gap: 12 }}>
          {paragraphs.map((p, i) => (
            <Text key={i} style={{ fontSize: 11.5, lineHeight: 1.7, textAlign: "justify" }}>
              {p}
            </Text>
          ))}
        </View>
        <View style={{ marginTop: 50, flexDirection: "row", justifyContent: "space-between" }} wrap={false}>
          <View>
            <Text style={{ fontSize: 10 }}>Date of issue: {signed ? formatDate(issuedDate) : "..................."}</Text>
            <Text style={{ fontSize: 10, marginTop: 4 }}>Serial No.: {serialNo}</Text>
          </View>
          <View style={{ width: 190 }}>
            <Text style={{ borderTopWidth: 0.8, borderTopColor: "#334155", paddingTop: 3, fontSize: 10, textAlign: "center" }}>Principal</Text>
            <Text style={{ fontSize: 8.5, textAlign: "center", color: "#475569" }}>Galpanawa Muslim Maha Vidyalaya</Text>
          </View>
        </View>
        <Footer left={`${CERT_LABEL[kind]} · ${serialNo}`} />
      </Page>
    </Document>
  );
}
