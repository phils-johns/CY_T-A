import type { Metadata, Viewport } from "next";
import "../styles.css";
import { PwaControls } from "./pwa-controls";

export const metadata: Metadata = {
  title: "CY-BUSINESS | Des services utiles, des liens qui comptent",
  description: "Découvrez les services CY-BUSINESS : CY-TRADE AFRICA et CY-rent.",
  manifest: "/manifest.json",
  icons: {
    icon: "/cy-business-icone-1024.png",
    apple: "/cy-business-icone-1024.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0F4C75",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body>
        <PwaControls />
        {children}
      </body>
    </html>
  );
}
