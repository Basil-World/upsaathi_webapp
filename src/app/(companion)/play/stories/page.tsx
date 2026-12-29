"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { STORIES } from "../../../../../convex/storyData";
import { BigButton, Page, PlayHeader, playCss as css } from "@/components/play/kit";
import { StoryReader, type Voice } from "@/components/play/StoryReader";
import { useNow } from "@/utils/alertDisplay";
import { dayNumber } from "@/utils/playStats";
import { teddyStatus } from "@/utils/teddyStatus";

export default function StoriesPage() {
  const now = useNow(15_000);
  const child = useQuery(api.childProfile.get);
  const teddy = teddyStatus(useQuery(api.health.getSystemStatus)?.devices, now).status;
  const [chosen, setChosen] = useState<Voice | null>(null);
  const [open, setOpen] = useState<number | null>(null);

  const voice: Voice = chosen ?? (teddy === "online" ? "teddy" : "phone");
  const tonight = dayNumber(now) % STORIES.length;
  const story = STORIES[tonight];

  return (
    <Page theme="night">
      <PlayHeader title="Bedtime stories" back="/play" />
      <div style={{ borderRadius: "28px", padding: "22px 20px", background: `radial-gradient(circle at 85% 20%, rgba(255,235,180,0.35), transparent 45%), ${story.color}` }}>
        <div aria-hidden style={{ fontSize: "5rem", lineHeight: 1.1, textAlign: "center" }}>{story.art}</div>
        <p style={{ fontWeight: 700, color: "#FFE2A0" }}>Tonight&apos;s story</p>
        <h2 style={{ fontSize: "1.6rem", fontWeight: 800, marginBottom: "14px" }}>{story.title}</h2>
        <BigButton tone="yellow" onClick={() => setOpen(tonight)}>Read to me</BigButton>
      </div>

      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "8px" }}>Who reads?</h2>
        <div role="group" aria-label="Who reads" style={{ display: "flex", gap: "8px" }}>
          {(["teddy", "phone"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={voice === v} onClick={() => setChosen(v)} className={css.pill} style={{ flex: 1, justifyContent: "center", ...(voice === v && { background: "#FFC83D", color: "#12355B" }) }}>{v === "teddy" ? "🧸 Teddy" : "📱 This phone"}</button>
          ))}
        </div>
        {(teddy === "offline" || teddy === "never") && <p style={{ marginTop: "8px", fontSize: "0.9rem" }}>The teddy is offline. This phone can read instead.</p>}
      </div>

      <h2 style={{ fontSize: "1.2rem" }}>More stories</h2>
      {STORIES.map((s, i) => i !== tonight && (
        <button key={s.id} type="button" onClick={() => setOpen(i)} className={css.card} style={{ display: "flex", alignItems: "center", gap: "14px", border: "none", font: "inherit", textAlign: "left", cursor: "pointer" }}>
          <span aria-hidden style={{ width: "62px", height: "62px", borderRadius: "20px", display: "grid", placeItems: "center", fontSize: "2rem", background: s.color, flexShrink: 0 }}>{s.art}</span>
          <span style={{ flex: 1, fontSize: "1.1rem", fontWeight: 700 }}>{s.title}</span>
          <span aria-hidden style={{ fontSize: "1.4rem" }}>›</span>
        </button>
      ))}

      {open !== null && (
        <StoryReader key={open} story={STORIES[open]} startWith={voice} childName={child?.name} onMore={() => setOpen((open + 1) % STORIES.length)} onClose={() => setOpen(null)} />
      )}
    </Page>
  );
}
