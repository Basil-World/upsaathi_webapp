"use client";

import { Screen, buttonStyle, cardStyle } from "@/components/ui";

/** Shown when a page can't load. Says plainly that alerts may not be visible here. */
export default function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  return (
    <Screen>
      <div role="alert" style={{ ...cardStyle, textAlign: "center", padding: "28px 20px", marginTop: "80px" }}>
        <h1 style={{ fontSize: "1.25rem", marginBottom: "8px" }}>This page couldn&apos;t load</h1>
        <p>Alerts may not show here until it works again. Please check on your child directly.</p>
        <button style={buttonStyle("primary", { full: true })} onClick={onRetry}>Try again</button>
      </div>
    </Screen>
  );
}
