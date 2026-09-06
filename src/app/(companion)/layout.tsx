import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import Navigation from "@/components/Navigation";
import ReminderEngine from "@/components/ReminderEngine";
import { LanguageProvider } from "@/context/LanguageContext";
import ConvexClientProvider from "@/components/ConvexClientProvider";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#4F46E5",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "Upsaathi - Caregiver Companion",
  description: "A modern, mobile-first companion app for caregivers.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Upsaathi",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <ConvexClientProvider>
          <LanguageProvider>
            <ReminderEngine />
            <div className="app-container">
              <main className="main-content">
                {children}
              </main>
              <Navigation />
            </div>
          </LanguageProvider>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
