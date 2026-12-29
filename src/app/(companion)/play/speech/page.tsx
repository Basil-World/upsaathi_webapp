"use client";

import { useState, useSyncExternalStore } from "react";
import { BigButton, Meter, Page, Penguin, Pill, PlayHeader, playCss as css } from "@/components/play/kit";
import { SoundPill } from "@/components/play/SoundPill";
import { SpeechSession } from "@/components/play/SpeechSession";
import { SOUNDS } from "@/data/speech";
import { usePlayRecords } from "@/hooks/usePlay";
import { useNow } from "@/utils/alertDisplay";
import { canListen, listening } from "@/utils/listen";
import { isMuted } from "@/utils/playSound";
import { soundCounts, thisWeek } from "@/utils/playStats";
import { say } from "@/utils/voice";

export default function SpeechPage() {
  const now = useNow(60_000);
  const records = usePlayRecords(now);
  const [picked, setPicked] = useState<string | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const [round, setRound] = useState(0); // 0: not playing

  // Goes on where the family left off
  const lastTime = records?.find((r) => r.game === "speech");
  const sound = SOUNDS.find((s) => s.id === (picked ?? lastTime?.item.split(":")[0])) ?? SOUNDS[0];
  const usual = records?.find((r) => r.game === "speech" && r.item.startsWith(`${sound.id}:`))?.level ?? 0;
  const at = Math.min(level ?? usual, sound.levels.length - 1);
  const counts = soundCounts(thisWeek(records ?? [], now));

  const start = (l: number) => {
    setPicked(sound.id); // so a result arriving meanwhile can't switch the sound
    setLevel(l);
    setRound(round + 1);
    if (!isMuted()) void say(`Say: ${sound.levels[l].items[0].text}`, 0.8);
  };

  return (
    <Page theme="speech">
      <PlayHeader title="Speak with Penguin" back="/play" right={<SoundPill />} />
      <div className={css.card} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
        <Penguin height={112} />
        <h2 style={{ fontSize: "1.4rem", fontWeight: 800 }}>Which sound shall we practise?</h2>
      </div>
      <div role="group" aria-label="Sound" style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
        {SOUNDS.map((s) => {
          const on = s.id === sound.id;
          const count = counts.find((c) => c.sound === s.id);
          return (
            <button key={s.id} type="button" aria-pressed={on} onClick={() => { setPicked(s.id); setLevel(null); }} style={{ font: "inherit", color: "inherit", cursor: "pointer", border: `3px solid ${on ? "#C93F24" : "transparent"}`, borderRadius: "24px", padding: "10px 10px 12px", background: s.color }}>
              <span aria-hidden style={{ display: "block", fontSize: "1.9rem", lineHeight: 1.2 }}>{s.icon}</span>
              <span style={{ display: "block", fontSize: "1.6rem", fontWeight: 800, lineHeight: 1.1 }}>{s.letter}</span>
              <span style={{ display: "block", fontSize: "0.75rem", margin: "2px 0 5px" }}>{count ? `${count.right} of ${count.total}` : "New"}</span>
              <Meter value={count?.right ?? 0} max={count?.total ?? 1} color="#C93F24" track="rgba(255,255,255,0.75)" />
            </button>
          );
        })}
      </div>
      <div className={css.card}>
        <h2 style={{ fontSize: "1.1rem", marginBottom: "8px" }}>The {sound.letter} sound</h2>
        <div role="group" aria-label="Level" style={{ display: "flex", gap: "8px", marginBottom: "10px" }}>
          {sound.levels.map((l, i) => (
            <button key={l.name} type="button" aria-pressed={i === at} onClick={() => setLevel(i)} className={css.pill} style={i === at ? { background: "#C93F24", color: "#fff" } : { background: "#FFF1EB", boxShadow: "none" }}>{l.name}</button>
          ))}
        </div>
        <p style={{ marginBottom: "14px" }}>{sound.tip}</p>
        <BigButton tone="coral" disabled={!records} onClick={() => start(at)}>Start</BigButton>
      </div>
      <ListenSetting />
      <p style={{ fontSize: "0.85rem" }}>Keep it short and playful. This does not replace speech therapy: ask your child&apos;s speech therapist which sounds to practise.</p>
      <Pill href="/play/progress">⭐ See progress</Pill>

      {round > 0 && <SpeechSession key={round} sound={sound} level={at} onLevel={start} onClose={() => setRound(0)} />}
    </Page>
  );
}

function ListenSetting() {
  const on = listening.useValue();
  const available = useSyncExternalStore(() => () => {}, canListen, () => false);
  if (!available) return null;
  return (
    <div className={css.card}>
      <label style={{ display: "flex", alignItems: "center", gap: "12px", cursor: "pointer" }}>
        <span style={{ flex: 1, fontSize: "1.1rem", fontWeight: 800 }}>Penguin listens</span>
        <input type="checkbox" role="switch" checked={on} onChange={(e) => listening.set(e.target.checked)} style={{ width: "26px", height: "26px", accentColor: "#C93F24" }} />
      </label>
      <p style={{ fontSize: "0.9rem" }}>Penguin tells you if it heard the word. It is only a hint and often gets children&apos;s speech wrong, so you decide. When this is on, your browser may send the sound to its maker, such as Google or Apple.</p>
    </div>
  );
}
