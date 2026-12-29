"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../../../convex/_generated/api";
import { BigButton, Meter, Page, Penguin, Pill, PlayHeader, playCss as css } from "@/components/play/kit";
import { MoveSession, type Turn } from "@/components/play/MoveSession";
import { SoundPill } from "@/components/play/SoundPill";
import { CATEGORIES, MOVES, WHEN_TO_STOP, type Category, type Move } from "@/data/moves";
import { usePlayRecords } from "@/hooks/usePlay";
import { useNow } from "@/utils/alertDisplay";
import { DAILY_GOAL, currentLevel, fitsAge, movesDoneToday, needsNothing, readyForNext, todaysMoves } from "@/utils/playStats";

export default function MovePage() {
  const now = useNow(60_000);
  const records = usePlayRecords(now);
  const child = useQuery(api.childProfile.get);
  const [category, setCategory] = useState<Category | null>(null);
  const [turns, setTurns] = useState<Turn[] | null>(null);

  const age = child?.age;
  const loading = records === undefined || child === undefined;
  const moves = MOVES.filter((m) => fitsAge(m, age));
  const done = records ? movesDoneToday(records, now) : 0;
  const play = (picked: Move[]) => setTurns(picked.map((move) => ({ move, level: currentLevel(records ?? [], move) })));
  const surprise = () => {
    const ready = moves.filter(needsNothing);
    play([ready[Math.floor(Math.random() * ready.length)]]);
  };

  return (
    <Page>
      <PlayHeader title="Move with Penguin" back="/play" right={<SoundPill />} />
      <div className={css.card} style={{ display: "flex", alignItems: "center", gap: "10px", background: "linear-gradient(120deg, #fff, #E4F0FF)" }}>
        <div style={{ flex: 1 }}>
          <p>Hi{child ? ` ${child.name}` : " there"}! 👋</p>
          <h2 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "12px" }}>Ready to move?</h2>
          <BigButton disabled={loading} onClick={() => play(todaysMoves(MOVES, age, now))}>Today&apos;s moves</BigButton>
          <div style={{ height: "8px" }} />
          <BigButton tone="yellow" disabled={loading} onClick={surprise}>Surprise me</BigButton>
        </div>
        <Penguin height={170} />
      </div>

      <div className={css.card} style={{ color: "#fff", background: "linear-gradient(120deg, #1F6FD1, #4453D6)" }}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "8px" }}>{done >= DAILY_GOAL ? "Today's goal reached! 🎉" : `Today's goal: ${done} of ${DAILY_GOAL} moves`}</h2>
        <Meter value={done} max={DAILY_GOAL} track="rgba(255,255,255,0.3)" />
      </div>

      <div role="group" aria-label="Kind of move" style={{ display: "flex", gap: "12px", overflowX: "auto", scrollbarWidth: "none", margin: "0 -18px", padding: "2px 18px 6px" }}>
        {[{ id: null, name: "All", icon: "⭐", color: "#fff" }, ...CATEGORIES].map((c) => {
          const on = category === c.id;
          return (
            <button key={c.name} type="button" aria-pressed={on} onClick={() => setCategory(c.id)} style={{ font: "inherit", fontSize: "0.85rem", fontWeight: 700, color: on ? "#005999" : "inherit", background: "none", border: "none", cursor: "pointer", flexShrink: 0, minWidth: "64px", maxWidth: "80px", lineHeight: 1.1 }}>
              <span aria-hidden style={{ display: "grid", placeItems: "center", width: "60px", height: "60px", margin: "0 auto 5px", borderRadius: "20px", fontSize: "1.8rem", background: on ? "#1F6FD1" : c.color }}>{c.icon}</span>
              {c.name}
            </button>
          );
        })}
      </div>

      {moves.filter((m) => !category || m.category === category).map((m) => {
        const level = currentLevel(records ?? [], m);
        const needs = m.needs.filter((n) => n.kind === "needed").map((n) => n.item);
        return (
          <Link key={m.id} href={`/play/move/${m.id}`} className={css.card} style={{ display: "flex", alignItems: "center", gap: "13px", padding: "12px 14px", textDecoration: "none" }}>
            <span aria-hidden style={{ display: "grid", placeItems: "center", width: "62px", height: "62px", borderRadius: "20px", fontSize: "2rem", background: m.color, flexShrink: 0 }}>{m.icon}</span>
            <span style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
              <span style={{ display: "block", fontWeight: 800, fontSize: "1.1rem" }}>{m.title}</span>
              <span style={{ display: "block", fontSize: "0.9rem" }}>{m.levels[level].text}</span>
              {needs.length > 0 && <span style={{ display: "block", fontSize: "0.82rem", color: "#92400E" }}>You need: {needs.map((n) => n[0].toLowerCase() + n.slice(1)).join(", ")}</span>}
              {records && readyForNext(records, m, level) && <span style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#15803D" }}>Ready for a harder level?</span>}
            </span>
            <span aria-hidden style={{ fontSize: "1.4rem", color: "#1F6FD1" }}>›</span>
          </Link>
        );
      })}

      <details className={css.card} style={{ background: "#FFF6DD" }}>
        <summary style={{ fontWeight: 800, cursor: "pointer" }}>✋ When to stop and ask your doctor or therapist</summary>
        <ul style={{ paddingLeft: "18px", marginTop: "8px" }}>{WHEN_TO_STOP.map((s) => <li key={s}>{s}</li>)}</ul>
      </details>
      <p style={{ fontSize: "0.85rem" }}>This is play at home. It does not replace your child&apos;s therapist. Ask an occupational therapist which moves and levels suit your child.</p>
      <Pill href="/play/progress">⭐ See progress</Pill>

      {turns && <MoveSession turns={turns} big={(age ?? 0) >= 8} onClose={() => setTurns(null)} />}
    </Page>
  );
}
