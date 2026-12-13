import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Galpanawa MMV", template: "%s · Galpanawa MMV" },
  description: "School management system — NK/Galpanawa Muslim Maha Vidyalaya",
  robots: { index: false, follow: false }, // private system: keep out of search engines
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      {/* Browser extensions (e.g. Grammarly) add attributes to <body> before React loads; ignore those mismatches here only. */}
      <body className="min-h-full font-sans text-ink" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
