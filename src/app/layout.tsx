import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "SOUNDPRINT® — Turn sound into art.",
  description:
    "Un studio créatif local. Transforme ton audio en affiche générative : waveforms, fréquences, typographie brute et empreintes sonores uniques.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
