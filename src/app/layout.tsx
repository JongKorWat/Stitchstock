import type { Metadata } from "next";
import "@fontsource-variable/inter";
import "./globals.css";

export const metadata: Metadata = {
  title: "StitchStock — know what to check first",
  description:
    "Compare last week's and this week's sales and inventory CSVs in your browser. Get a ranked list of stockout risks and unusual swings, with the evidence behind each one.",
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
