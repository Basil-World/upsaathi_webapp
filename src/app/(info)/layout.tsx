import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";

// Pages anyone can read without the app or an account

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };
export const metadata: Metadata = { title: "Upsaathi: how we handle your data", icons: { icon: "/favicon.ico" } };

export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <main style={{ maxWidth: "640px", margin: "0 auto" }}>{children}</main>
      </body>
    </html>
  );
}
