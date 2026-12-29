"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { Check, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { OUTCOMES } from "../../convex/alertRules";
import { formatWhen } from "@/utils/alertDisplay";
import { BigButton, Penguin, playCss as css } from "@/components/play/kit";
import { roundIconButton } from "@/components/ui";
import { t, translate } from "@/i18n";

// A soft colour behind each picture, in the order of OUTCOMES
const TINTS = ["#FFEFD2", "#E6E3FA", "#FFE1DA", "#DDEBFF", "#E3F4E4", "#E9EEF5"];

/** "What happened?", asked by Penguin after a cry or fall was checked. One tap saves; it can always be skipped. */
export function OutcomeSheet({ alert, now, onClose }: { alert: Doc<"alerts">; now: number; onClose: () => void }) {
  const setOutcome = useMutation(api.alerts.setOutcome);
  const [picked, setPicked] = useState(alert.outcome);
  const [note, setNote] = useState(alert.note ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const save = async (outcome: string) => {
    setPicked(outcome);
    setState("saving");
    try {
      await setOutcome({ id: alert._id, outcome, note });
      setState("saved");
      return true;
    } catch {
      setState("failed");
      return false;
    }
  };
  const finish = async () => {
    if (!picked) return onClose();
    const unsaved = state === "failed" || note.trim() !== (alert.note ?? "");
    if (!unsaved || (await save(picked))) onClose();
  };

  const fall = alert.type === "fall_detection";
  return (
    <div onClick={(e) => e.target === e.currentTarget && onClose()} style={{ position: "fixed", inset: 0, backgroundColor: "rgba(15,23,42,0.55)", display: "flex", alignItems: "flex-end", justifyContent: "center", zIndex: 9999 }}>
      <div role="dialog" aria-modal="true" aria-label={t("What happened?")} className={css.sheet}>
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <Penguin height={104} happy={state === "saved"} />
          <div className={css.bubble} style={{ paddingRight: "48px" }}>
            <h2 ref={heading} tabIndex={-1} style={{ fontSize: "1.3rem", fontWeight: 800, outline: "none" }}>{state === "saved" ? t("Thank you!") : t("What happened?")}</h2>
            <p role="status" style={{ fontSize: "0.9rem" }}>{state === "saved" ? t("Saved for your report.") : t(fall ? "Fall at {when}" : "Crying at {when}", { when: formatWhen(alert.timestamp, now) })}</p>
          </div>
          <button type="button" onClick={onClose} aria-label={t("Close")} style={{ ...roundIconButton, position: "absolute", top: "14px", right: "14px" }}><X size={20} /></button>
        </div>
        <div role="group" aria-label={t("Answers")} style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
          {Object.entries(OUTCOMES[alert.type] ?? {}).map(([key, o], i) => (
            <button key={key} type="button" aria-pressed={picked === key} onClick={() => void save(key)} className={css.tile}>
              <span aria-hidden className={css.face} style={{ backgroundColor: TINTS[i % TINTS.length] }}>{o.icon}</span>
              {translate(o.label)}
              {picked === key && <span aria-hidden className={`${css.tick} ${css.pop}`}><Check size={15} strokeWidth={3.5} /></span>}
            </button>
          ))}
        </div>
        {picked && <input aria-label={t("Note (optional)")} className={css.field} value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={fall ? t("Add a note, e.g. near the sofa") : t("Add a note, e.g. missed the nap")} style={{ minHeight: "52px", fontSize: "1rem" }} />}
        {state === "failed" && <p role="alert" style={{ color: "#B91C1C", fontWeight: 700 }}>{t("That didn't save. Check your connection and try again.")}</p>}
        <BigButton tone={picked ? "blue" : "plain"} disabled={state === "saving"} onClick={() => void finish()}>{!picked ? t("Skip") : state === "saving" ? t("Saving…") : state === "failed" ? t("Try again") : t("Done")}</BigButton>
      </div>
    </div>
  );
}
