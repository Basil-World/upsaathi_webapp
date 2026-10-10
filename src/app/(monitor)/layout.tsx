import type { Metadata, Viewport } from "next";
import "../globals.css";

export const viewport: Viewport = {
  themeColor: "#0F172A",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Upsaathi Status",
  description: "Pre-demo health check for Convex, ESP32, speaker, MQTT and tunnels.",
};

export default function MonitorLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
