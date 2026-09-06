import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import ConvexClientProvider from "@/components/ConvexClientProvider";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#DC2626",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "Emergency Safety Card",
  description: "Teddy belly QR safety card.",
};

export default function EmergencyLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className} style={{ backgroundColor: "#F1F5F9", margin: 0 }}>
        <ConvexClientProvider>
          <LanguageProvider>
            <div
              style={{
                maxWidth: "480px",
                margin: "0 auto",
                minHeight: "100vh",
                backgroundColor: "#FFFFFF",
                boxShadow: "0 10px 30px rgba(0,0,0,0.08)",
                display: "flex",
                flexDirection: "column",
              }}
            >
              {children}
            </div>
          </LanguageProvider>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
