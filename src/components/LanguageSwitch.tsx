"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { LANGUAGES, currentLanguage, setLanguage, t } from "@/i18n";
import { Segmented } from "@/components/Segmented";
import { Contained, cardStyle, colors } from "@/components/ui";

let justChosen = false; // the app starts again in the new language: keep the focus where it was

/** English or Malayalam, for this phone only. */
export function LanguageSwitch() {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (justChosen) box.current?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    justChosen = false;
  }, []);
  const choose = (language: typeof LANGUAGES[number]["id"]) => {
    justChosen = language !== currentLanguage();
    setLanguage(language);
  };
  return <div ref={box}><Segmented label={t("App language")} options={LANGUAGES} value={currentLanguage()} onChange={choose} /></div>;
}

const title: React.CSSProperties = { fontWeight: 600, marginBottom: "2px" };
const text: React.CSSProperties = { margin: "0 0 10px", fontSize: "0.85rem", color: "var(--text-secondary)" };

function TeddyLanguage() {
  const language = useQuery(api.teddyLanguage.get);
  const save = useMutation(api.teddyLanguage.set);
  const [failed, setFailed] = useState(false);
  if (language === undefined) return null;
  const choose = async (to: typeof language) => {
    setFailed(false);
    try {
      await save({ language: to });
    } catch {
      setFailed(true);
    }
  };
  return (
    <div style={{ marginTop: "18px" }}>
      <div style={title}>{t("Teddy speaks")}</div>
      <p style={text}>{t("For everyone in the family. Stories stay in English.")}</p>
      <Segmented label={t("Teddy speaks")} options={LANGUAGES} value={language} onChange={(to) => void choose(to)} />
      {failed && <p role="alert" style={{ margin: "8px 0 0", fontSize: "0.85rem", color: colors.danger }}>{t("That didn't save. Check your connection and try again.")}</p>}
    </div>
  );
}

/** Profile: the language of the app on this phone, and of the teddy. */
export function LanguageCard() {
  return (
    <div style={cardStyle}>
      <div style={title}>{t("App language")}</div>
      <p style={text}>{t("For this phone only. Games stay in English.")}</p>
      <LanguageSwitch />
      <Contained fallback={null}><TeddyLanguage /></Contained>
    </div>
  );
}
