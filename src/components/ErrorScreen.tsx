"use client";

import { Screen, buttonStyle, cardStyle } from "@/components/ui";
import { t, useLanguage } from "@/i18n";

/** Shown when a page can't load. Says plainly that alerts may not be visible here. */
export default function ErrorScreen({ onRetry }: { onRetry: () => void }) {
  useLanguage(); // this may stand in for the whole app
  return (
    <Screen>
      <div role="alert" style={{ ...cardStyle, textAlign: "center", padding: "28px 20px", marginTop: "80px" }}>
        <h1 style={{ fontSize: "1.25rem", marginBottom: "8px" }}>{t("This page couldn't load")}</h1>
        <p>{t("Alerts may not show here until it works again. Please check on your child directly.")}</p>
        <button style={buttonStyle("primary", { full: true })} onClick={onRetry}>{t("Try again")}</button>
      </div>
    </Screen>
  );
}
