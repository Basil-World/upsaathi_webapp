"use client";

import "./globals.css";
import ErrorScreen from "@/components/ErrorScreen";

// Replaces the whole layout when the layout itself fails, so it brings its own html and body
export default function GlobalError() {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif" }}>
        <title>Upsaathi</title>
        <div className="app-container"><ErrorScreen onRetry={() => window.location.reload()} /></div>
      </body>
    </html>
  );
}
