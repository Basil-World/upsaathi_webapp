"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { Check, ChevronRight } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { useEmergencyContact } from "@/hooks/useEmergencyContact";
import { usePhoneNotifications } from "@/hooks/usePhoneNotifications";
import { phoneSetting } from "@/utils/phoneSetting";
import { useDemo } from "@/demo/demoMode";
import { BigButton, Penguin } from "@/components/play/kit";
import { cardStyle, colors } from "@/components/ui";
import { t } from "@/i18n";

const hidden = phoneSetting("upsaathi_setup_hidden");

/** Home: Penguin invites a new caregiver to set up; afterwards, what was skipped. Gone once all is done. */
export function SetupGuide() {
  const child = useQuery(api.childProfile.get);
  const contact = useEmergencyContact();
  const { status } = usePhoneNotifications();
  const isHidden = hidden.useValue();
  const demo = useDemo();
  if (demo || isHidden || child === undefined || status === "checking") return null;

  const steps = [
    { name: t("Add your child"), href: "/welcome", done: child !== null },
    { name: t("Add an emergency contact"), href: "/profile#contact", done: Boolean(contact.phone) },
    { name: t("Turn on phone notifications"), href: "/profile#notifications", done: status === "on" },
  ];
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;

  if (child === null) {
    return (
      <section aria-label={t("Get ready")} style={{ ...cardStyle, padding: "14px 16px", display: "flex", alignItems: "center", gap: "14px"}}>
        <Penguin height={112} />
        <div style={{ flex: 1 }}>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{t("Hi! I'm Penguin 👋")}</h2>
          <p style={{ margin: "2px 0 10px", fontSize: "0.9rem", color: "#475569" }}>{t("Let's get your app ready. It takes about a minute.")}</p>
          <BigButton href="/welcome">{t("Start")}</BigButton>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={t("Get ready")} style={{ ...cardStyle, padding: "14px 16px 6px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h2 style={{ margin: 0, fontSize: "1.05rem" }}>{t("Get ready")}{" "}<span style={{ fontSize: "0.85rem", fontWeight: 600, color: "#475569" }}>{t("{done} of {all} done", { done, all: steps.length })}</span></h2>
        <button onClick={() => hidden.set(true)} style={{ flexShrink: 0, whiteSpace: "nowrap", minHeight: "44px", minWidth: "44px", padding: "0 4px", background: "none", border: "none", font: "inherit", fontSize: "0.85rem", fontWeight: 600, color: "#475569", cursor: "pointer" }}>{t("Hide")}</button>
      </div>
      {steps.map((s) => (
        <Link key={s.name} href={s.href} style={{ display: "flex", alignItems: "center", gap: "12px", minHeight: "48px", borderTop: `1px solid ${colors.border}`, color: "inherit", textDecoration: "none", fontWeight: 600, fontSize: "0.95rem" }}>
          <span role="img" aria-label={s.done ? t("Done") : t("To do")} style={{ width: "24px", height: "24px", borderRadius: "50%", display: "grid", placeItems: "center", flexShrink: 0, backgroundColor: s.done ? colors.success : "#fff", border: `2px solid ${s.done ? colors.success : "#94A3B8"}`, color: "#fff" }}>{s.done && <Check size={15} strokeWidth={3} />}</span>
          <span style={{ flex: 1, color: s.done ? "#475569" : undefined }}>{s.name}</span>
          {!s.done && <ChevronRight size={18} color={colors.muted} />}
        </Link>
      ))}
    </section>
  );
}
