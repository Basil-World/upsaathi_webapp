"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../../../../../convex/_generated/api";
import { BigButton, Page, PlayHeader, playCss as css } from "@/components/play/kit";
import { MoveSession, SafetyCard } from "@/components/play/MoveSession";
import { EmptyState } from "@/components/ui";
import { MOVES, type Move } from "@/data/moves";
import { usePlayRecords } from "@/hooks/usePlay";
import { useNow } from "@/utils/alertDisplay";
import { currentLevel, readyForNext } from "@/utils/playStats";

export default function MoveDetailPage() {
  const { id } = useParams<{ id: string }>();
  const move = MOVES.find((m) => m.id === id);
  return (
    <Page>
      <PlayHeader title={move?.title ?? "Move"} back="/play/move" />
      {move ? <Detail move={move} /> : <EmptyState>This move doesn&apos;t exist.</EmptyState>}
    </Page>
  );
}

function Detail({ move }: { move: Move }) {
  const now = useNow(60_000);
  const records = usePlayRecords(now);
  const age = useQuery(api.childProfile.get)?.age;
  const [picked, setPicked] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const usual = currentLevel(records ?? [], move);
  const level = picked ?? usual;

  return (
    <>
      <div aria-hidden style={{ height: "150px", borderRadius: "26px", display: "grid", placeItems: "center", fontSize: "5.5rem", background: `repeating-conic-gradient(${move.color} 0 12deg, #fff 12deg 24deg)` }}>{move.icon}</div>
      <p style={{ fontSize: "1.1rem" }}>{move.summary}</p>

      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "8px" }}>How much?</h2>
        <div role="group" aria-label="Level" style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
          {move.levels.map((l, i) => (
            <button key={l.text} type="button" aria-pressed={i === level} onClick={() => setPicked(i)} className={css.pill} style={i === level ? { background: "#1F6FD1", color: "#fff" } : { background: "#EEF4FD", boxShadow: "none" }}>{l.text}</button>
          ))}
        </div>
        {records && readyForNext(records, move, usual) && <p style={{ marginTop: "10px", fontWeight: 700, color: "#15803D" }}>&ldquo;{move.levels[usual].text}&rdquo; went well lately. You could try &ldquo;{move.levels[usual + 1].text}&rdquo;.</p>}
      </div>
      <BigButton onClick={() => setPlaying(true)} disabled={!records}>Start this move</BigButton>

      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem" }}>You need</h2>
        {move.needs.map((n) => (
          <div key={n.item} style={{ marginTop: "6px", lineHeight: 1.3 }}>
            {n.item}{n.kind === "optional" && !/optional/i.test(n.item) ? " (optional)" : ""}
            {n.swap && <div style={{ fontSize: "0.9rem", opacity: 0.8 }}>Or: {n.swap}</div>}
          </div>
        ))}
      </div>
      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem" }}>Set up</h2>
        {move.setup.map((s) => <p key={s} style={{ marginTop: "6px" }}>{s}</p>)}
      </div>
      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem" }}>Steps</h2>
        {move.steps.map((s) => <p key={s.text} style={{ marginTop: "6px", display: "flex", gap: "10px" }}><span aria-hidden>{s.icon}</span>{s.text}</p>)}
      </div>
      <SafetyCard move={move} />
      <details className={css.card}>
        <summary style={{ fontWeight: 800, cursor: "pointer" }}>Why it helps, easier and harder</summary>
        <p style={{ marginTop: "8px" }}>{move.why}</p>
        <p style={{ marginTop: "8px" }}><b>Easier:</b> {move.easier}</p>
        <p style={{ marginTop: "8px" }}><b>Harder:</b> {move.harder}</p>
      </details>

      {playing && <MoveSession turns={[{ move, level }]} big={(age ?? 0) >= 8} onClose={() => { setPlaying(false); setPicked(null); }} />}
    </>
  );
}
