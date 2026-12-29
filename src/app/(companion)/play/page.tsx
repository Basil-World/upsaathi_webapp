"use client";

import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../convex/_generated/api";
import { TopIcons } from "@/components/TopIcons";
import { Page, Penguin, Pill, playCss as css } from "@/components/play/kit";
import { usePlayRecords } from "@/hooks/usePlay";
import { useNow } from "@/utils/alertDisplay";
import { DAILY_GOAL, movesDoneToday, stars, thisWeek } from "@/utils/playStats";

export default function PlayPage() {
  const now = useNow(60_000);
  const records = usePlayRecords(now);
  const child = useQuery(api.childProfile.get);
  const week = stars(thisWeek(records ?? [], now));
  const cards = [
    { href: "/play/move", icon: "🐻", title: "Move with Penguin", text: records ? `${movesDoneToday(records, now)} of ${DAILY_GOAL} moves done today` : "Short movement games", go: "Play", bg: "linear-gradient(120deg, #1F6FD1, #005999)" },
    { href: "/play/speech", icon: "🗣️", title: "Speak with Penguin", text: "Practise sounds and words", go: "Practise", bg: "linear-gradient(120deg, #C93F24, #B8325C)" },
    { href: "/play/stories", icon: "🌙", title: "Bedtime stories", text: "A calm story, read aloud", go: "Read", bg: "linear-gradient(120deg, #1E2566, #5A46A0)" },
  ];
  return (
    <Page>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h1 style={{ fontSize: "1.8rem", fontWeight: 800 }}>Play</h1>
        <TopIcons />
      </div>
      <div className={css.card} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <Penguin height={112} />
        <div>
          <p>Hi{child ? ` ${child.name}` : " there"}! 👋</p>
          <h2 style={{ fontSize: "1.45rem", fontWeight: 800 }}>What shall we do today?</h2>
          <Pill href="/play/progress">⭐ {week} {week === 1 ? "star" : "stars"} this week</Pill>
        </div>
      </div>
      {cards.map((c) => (
        <Link key={c.href} href={c.href} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "18px", borderRadius: "26px", color: "#fff", textDecoration: "none", background: c.bg, boxShadow: "0 6px 16px rgba(30,40,100,0.18)" }}>
          <span style={{ flex: 1 }}>
            <span style={{ display: "block", fontSize: "1.35rem", fontWeight: 800, lineHeight: 1.15 }}>{c.title}</span>
            <span style={{ display: "block", margin: "3px 0 10px" }}>{c.text}</span>
            <span style={{ display: "inline-block", padding: "5px 20px", borderRadius: "99px", fontWeight: 800, color: "#12355B", background: "#FFC83D" }}>{c.go}</span>
          </span>
          <span aria-hidden style={{ fontSize: "3.8rem", lineHeight: 1 }}>{c.icon}</span>
        </Link>
      ))}
    </Page>
  );
}
