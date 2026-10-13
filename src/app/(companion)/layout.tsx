import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import Navigation from "@/components/Navigation";
import ConvexClientProvider from "@/components/ConvexClientProvider";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#4F46E5",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "Upsaathi",
  description: "Teddy companion: cry and fall alerts, reminders and sign to speech.",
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
      <head>
        {/* use-credentials: on Vercel's protected previews the manifest request must carry the login cookie */}
        <link rel="manifest" href="/manifest.json" crossOrigin="use-credentials" />
      </head>
      <body className={inter.className}>
        <ConvexClientProvider>
          <div className="app-container">
            <main className="main-content">{children}</main>
            <Navigation />
          </div>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
