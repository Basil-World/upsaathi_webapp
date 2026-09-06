import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import { LanguageProvider } from "@/context/LanguageContext";
import ConvexClientProvider from "@/components/ConvexClientProvider";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export const metadata: Metadata = {
  title: "Sign to Speech",
  description: "Real-time sign language translator.",
};

export default function SignLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={inter.className} style={{ margin: 0, padding: 0, backgroundColor: "#000", color: "#fff", height: "100vh", width: "100vw", overflow: "hidden" }}>
        <ConvexClientProvider>
          <LanguageProvider>
            {children}
          </LanguageProvider>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
