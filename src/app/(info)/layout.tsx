import type { Metadata, Viewport } from "next";
import { fonts } from "../fonts";
import "../globals.css";

// Pages anyone can read without the app or an account

export const viewport: Viewport = { themeColor: "#FFFFFF", width: "device-width", initialScale: 1 };
export const metadata: Metadata = { title: "Upsaathi: how we handle your data", icons: { icon: "/favicon.ico" } };

export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={fonts}>
        <main style={{ maxWidth: "640px", margin: "0 auto" }}>{children}</main>
      </body>
    </html>
  );
}
