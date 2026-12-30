"use client";

import "./globals.css";
import ErrorScreen from "@/components/ErrorScreen";
import { IS_APP } from "@/utils/platform";

// Inside the phone app only Home can be loaded afresh
const restart = () => (IS_APP ? window.location.replace("/") : window.location.reload());

// Replaces the whole layout when the layout itself fails, so it brings its own html and body
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif" }}>
        <title>Upsaathi</title>
        <div className="app-container"><ErrorScreen onRetry={restart} /></div>
      </body>
    </html>
  );
}
