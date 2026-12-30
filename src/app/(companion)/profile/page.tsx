"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { BarChart3, ChevronRight, ShieldCheck, UserRound } from "lucide-react";
import { api } from "../../../../convex/_generated/api";
import { Family } from "@/components/FamilyCard";
import { useDemo } from "@/demo/demoMode";
import { EmergencyContact } from "@/components/EmergencyContact";
import { LanguageCard } from "@/components/LanguageSwitch";
import { PhoneNotifications } from "@/components/PhoneNotifications";
import PrivacyLink from "@/components/PrivacyLink";
import { Contained, EmptyState, PageHeader, Screen, buttonStyle, cardStyle, colors, inputStyle } from "@/components/ui";
import { t } from "@/i18n";

function ChildCard() {
  const profile = useQuery(api.childProfile.get);
  const save = useMutation(api.childProfile.save);
  const [draft, setDraft] = useState<{ name: string; age: string } | null>(null);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  const submit = async (values: { name: string; age: string }) => {
    setState("saving");
    try {
      await save({ name: values.name, age: values.age === "" ? undefined : Number(values.age) });
      setDraft(null);
      setState("idle");
    } catch {
      setState("failed");
    }
  };

  return (
    <div style={{ ...cardStyle, padding: "20px", textAlign: "center" }}>
      <div style={{ width: "84px", height: "84px", borderRadius: "50%", margin: "0 auto 10px", backgroundColor: colors.primarySoft, color: colors.primary, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <UserRound size={42} />
      </div>
      {draft ? (
        <form onSubmit={(e) => { e.preventDefault(); void submit(draft); }} style={{ display: "flex", flexDirection: "column", gap: "10px", textAlign: "left" }}>
          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            {t("Name or nickname")}
            <input style={inputStyle} value={draft.name} maxLength={40} required autoComplete="off" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </label>
          <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>
            {t("Age (optional)")}
            <input style={inputStyle} type="number" inputMode="numeric" min={0} max={18} step={1} value={draft.age} onChange={(e) => setDraft({ ...draft, age: e.target.value })} />
          </label>
          <p style={{ margin: 0, fontSize: "0.85rem" }}>{t("A nickname is enough.")}</p>
          {state === "failed" && <p role="alert" style={{ margin: 0, fontSize: "0.85rem", color: colors.danger }}>{t("That didn't save. Check your connection and try again.")}</p>}
          <div style={{ display: "flex", gap: "8px" }}>
            <button type="button" onClick={() => { setDraft(null); setState("idle"); }} style={{ ...buttonStyle("secondary", { small: true }), flex: 1 }}>{t("Cancel")}</button>
            <button type="submit" disabled={state === "saving" || !draft.name.trim()} style={{ ...buttonStyle("primary", { small: true }), flex: 1, opacity: state === "saving" || !draft.name.trim() ? 0.5 : 1 }}>
              {state === "saving" ? t("Saving…") : t("Save")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <div style={{ fontSize: "1.25rem", fontWeight: 800, overflowWrap: "anywhere" }}>{profile === undefined ? t("Loading…") : (profile?.name ?? t("Your child"))}</div>
          {profile?.age !== undefined && <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)" }}>{t("Age {age}", { age: profile.age })}</div>}
          {profile === null && <Link href="/welcome" style={{ ...buttonStyle("primary", { small: true }), marginTop: "12px", textDecoration: "none" }}>{t("Add your child")}</Link>}
          {profile && <button onClick={() => setDraft({ name: profile.name, age: profile.age?.toString() ?? "" })} style={{ ...buttonStyle("secondary", { small: true }), marginTop: "12px" }}>{t("Edit")}</button>}
        </>
      )}
    </div>
  );
}

const heading = { margin: "6px 2px -6px", fontSize: "1rem" } as const;

const rowLink = { ...cardStyle, display: "flex", alignItems: "center", gap: "12px", color: "inherit", textDecoration: "none" } as const;

export default function ProfilePage() {
  const demo = useDemo();
  return (
    <Screen>
      <PageHeader title={t("Profile")} backHref="/" />
      <Contained fallback={<EmptyState>{t("Your child's details aren't available right now.")}</EmptyState>}><ChildCard /></Contained>
      {!demo && (
        <>
          <h2 style={heading}>{t("This phone")}</h2>
          <EmergencyContact />
          <Contained fallback={null}><PhoneNotifications /></Contained>
        </>
      )}
      <h2 style={heading}>{t("Language")}</h2>
      <LanguageCard />
      <h2 style={heading}>{t("Reports")}</h2>
      <Link href="/report" style={rowLink}>
        <BarChart3 size={22} color={colors.primary} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, fontWeight: 600 }}>{t("Report for parents, teachers and doctors")}</span>
        <ChevronRight size={20} color={colors.muted} />
      </Link>
      {!demo && <Contained fallback={null}><Family /></Contained>}
      <PrivacyLink style={rowLink}>
        <ShieldCheck size={22} color={colors.primary} style={{ flexShrink: 0 }} />
        <span style={{ flex: 1, fontWeight: 600 }}>{t("How we handle your data")}</span>
        <ChevronRight size={20} color={colors.muted} />
      </PrivacyLink>
    </Screen>
  );
}
