import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "../globals.css";
import Navigation from "@/components/Navigation";
import ConvexClientProvider from "@/components/ConvexClientProvider";
import SplashScreen from "@/components/SplashScreen";
import SignPhoneWorker from "@/components/SignPhoneWorker";
import GlobalAlertIsland from "@/components/GlobalAlertIsland";
import { AccountGate } from "@/components/AccountGate";
import OfflineBar from "@/components/OfflineBar";
import { Contained } from "@/components/ui";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  themeColor: "#FFFFFF", // the phone's own bars above and below the app
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  title: "Upsaathi",
  description: "Teddy companion: cry and fall alerts, reminders and sign to speech.",
  icons: {
    icon: [{ url: "/favicon.ico", sizes: "any" }, { url: "/icons/icon-192.png", type: "image/png", sizes: "192x192" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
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
          <Contained fallback={null}><SplashScreen /></Contained>
          <AccountGate>
            <Contained fallback={null}><SignPhoneWorker /></Contained>
            <div className="app-container">
              <OfflineBar />
              <main className="main-content">{children}</main>
              <Navigation />
            </div>
            <Contained fallback={null}><GlobalAlertIsland /></Contained>
          </AccountGate>
        </ConvexClientProvider>
      </body>
    </html>
  );
}
