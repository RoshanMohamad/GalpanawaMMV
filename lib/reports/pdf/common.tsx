import fs from "node:fs";
import path from "node:path";
import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatDate } from "@/lib/domain/dates";

/** Shared look of every printout (CLAUDE.md §3): crest, school name, report title, year/term, date; page X of Y and signature lines. */
export const NAVY = "#2E3192";
export const GREEN = "#006738";
export const SKY = "#BEE7FA";

export const styles = StyleSheet.create({
  page: { paddingTop: 28, paddingHorizontal: 28, paddingBottom: 50, fontSize: 9, fontFamily: "Helvetica", color: "#0f172a" },
  head: { flexDirection: "row", alignItems: "center", borderBottomWidth: 1.5, borderBottomColor: NAVY, paddingBottom: 8, marginBottom: 10 },
  logo: { width: 46, height: 46, marginRight: 10 },
  school: { fontSize: 14, fontWeight: 700, color: NAVY },
  sub: { fontSize: 9, color: "#475569" },
  title: { fontSize: 12, fontWeight: 700, color: GREEN, marginTop: 2 },
  meta: { fontSize: 8.5, color: "#475569", textAlign: "right" },
  footer: { position: "absolute", bottom: 18, left: 28, right: 28, flexDirection: "row", justifyContent: "space-between", fontSize: 8, color: "#64748b" },
  sign: { flexDirection: "row", justifyContent: "space-between", marginTop: 30 },
  signBox: { width: 160, borderTopWidth: 0.8, borderTopColor: "#334155", paddingTop: 3, fontSize: 8.5, textAlign: "center" },
  th: { backgroundColor: NAVY, color: "#fff", fontWeight: 700, fontSize: 8.5, padding: 3 },
  td: { padding: 2, borderBottomWidth: 0.5, borderBottomColor: "#cbd5e1" },
});

function logoData(): Buffer | null {
  try {
    return fs.readFileSync(path.join(process.cwd(), "public", "brand", "logo.png"));
  } catch {
    return null;
  }
}

export function Header({ title, subtitle }: { title: string; subtitle: string }) {
  const logo = logoData();
  return (
    <View style={styles.head} fixed>
      {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image is not an HTML <img> */}
      {logo && <Image src={{ data: logo, format: "png" }} style={styles.logo} />}
      <View style={{ flex: 1 }}>
        <Text style={styles.school}>Galpanawa Muslim Maha Vidyalaya</Text>
        <Text style={styles.sub}>Galpanawa · “Respect Others”</Text>
        <Text style={styles.title}>{title}</Text>
      </View>
      <View>
        <Text style={styles.meta}>{subtitle}</Text>
        <Text style={styles.meta}>Generated {formatDate(new Date())}</Text>
      </View>
    </View>
  );
}

export function Footer({ left }: { left: string }) {
  return (
    <View style={styles.footer} fixed>
      <Text>{left}</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );
}

export function Signatures({ labels }: { labels: string[] }) {
  return (
    <View style={styles.sign} wrap={false}>
      {labels.map((l) => (
        <Text key={l} style={styles.signBox}>
          {l}
        </Text>
      ))}
    </View>
  );
}

/** "A 75+, B 65+, C 50+, S 35+, W below 35" — plain ASCII, because the built-in PDF font has no ≥ glyph. */
export function bandsText(scale: readonly { grade: string; minMark: number }[]): string {
  const sorted = [...scale].sort((a, b) => b.minMark - a.minMark);
  return sorted.map((b, i) => (i === sorted.length - 1 && i > 0 ? `${b.grade} below ${sorted[i - 1].minMark}` : `${b.grade} ${b.minMark}+`)).join(", ");
}
