"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { AlertIcon } from "@/components/AlertIcon";
import { buttonStyle, cardStyle, colors } from "@/components/ui";
import { formatWhen } from "@/utils/alertDisplay";
import { t } from "@/i18n";

/** "Given" and "Not given" for one medicine reminder. The answer can be changed in the report. */
export function MedicineAnswer({ id, name, outcome, onSaved }: { id: Id<"alerts">; name: string; outcome?: string; onSaved?: () => void }) {
  const setOutcome = useMutation(api.alerts.setOutcome);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const answer = async (to: "given" | "not_given") => {
    setState("busy");
    try {
      await setOutcome({ id, outcome: to });
      setState("idle");
      onSaved?.();
    } catch {
      setState("failed");
    }
  };
  const button = { flex: 1, opacity: state === "busy" ? 0.6 : 1 };
  return (
    <div role="group" aria-label={t("Was it given? {name}", { name })}>
      <div style={{ display: "flex", gap: "10px" }}>
        <button type="button" aria-pressed={outcome === "given"} disabled={state === "busy"} onClick={() => void answer("given")} style={{ ...buttonStyle("success", { small: true }), ...button }}><Check size={18} />{" "}{t("Given")}</button>
        <button type="button" aria-pressed={outcome === "not_given"} disabled={state === "busy"} onClick={() => void answer("not_given")} style={{ ...buttonStyle("secondary", { small: true }), ...button }}><X size={18} />{" "}{t("Not given")}</button>
      </div>
      {state === "failed" && <p role="alert" style={{ margin: "8px 0 0", color: colors.danger, fontSize: "0.88rem" }}>{t("That didn't save. Check your connection and try again.")}</p>}
    </div>
  );
}

/** Every medicine reminder still waiting for an answer. */
export function WaitingMedicines({ now }: { now: number }) {
  return useQuery(api.alerts.getAlerts)?.map((a) => a.medicine !== undefined && <MedicineCard key={a._id} alert={a} now={now} />);
}

/** A medicine reminder nobody has answered yet. */
export function MedicineCard({ alert, now }: { alert: Doc<"alerts">; now: number }) {
  return (
    <article style={{ ...cardStyle, padding: "14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
        <AlertIcon type="medicine" />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: "1.05rem", fontWeight: 700, overflowWrap: "anywhere" }}>{alert.medicine}</div>
          <div style={{ fontSize: "0.88rem", color: "#475569" }}>{t("{when} · Was it given?", { when: formatWhen(alert.timestamp, now) })}</div>
        </div>
      </div>
      <MedicineAnswer id={alert._id} name={alert.medicine ?? ""} />
    </article>
  );
}
