import type { Metadata } from "next";
import "@fontsource-variable/inter/wght.css";
import "./globals.css";
import "./access.css";

export const metadata: Metadata = {
  title: "Nomadia · Mesa de soporte",
  description: "Atención a agencias de Nomadia Travel.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
