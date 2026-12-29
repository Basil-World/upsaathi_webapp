"use client";

import { useEffect, useRef, useState } from "react";
import { Ear, Mic, Play, Square, Volume2 } from "lucide-react";
import type { Sound } from "@/data/speech";
import { useSaveResult } from "@/hooks/usePlay";
import { useRecorder } from "@/hooks/useRecorder";
import { canListen, listenFor, listening, type Heard } from "@/utils/listen";
import { isMuted } from "@/utils/playSound";
import { onAlert, say, stopVoice } from "@/utils/voice";
import { BigButton, Meter, Penguin, Pill, Stage, playCss as css, useScreenOn } from "./kit";
import { SoundPill } from "./SoundPill";

const ROUND = 5;
const PRAISE = ["Lovely!", "Well said!", "Great talking!", "Super!", "Yes!"];
type Result = "done" | "tried" | "skipped";

export function SpeechSession({ sound, level, onLevel, onClose }: { sound: Sound; level: number; onLevel: (level: number) => void; onClose: () => void }) {
  const save = useSaveResult();
  const items = sound.levels[level].items;
  const [results, setResults] = useState<Result[]>([]);
  const index = results.length;
  const item = items[index % items.length];
  const finished = index >= ROUND;
  const right = results.filter((r) => r === "done").length;

  useScreenOn(!finished);
  useEffect(() => stopVoice, []);

  const answer = (result: Result) => {
    save({ game: "speech", item: `${sound.id}:${item.text}`, result, level });
    const after = [...results, result];
    setResults(after);
    if (isMuted()) return;
    const cheer = result === "done" ? PRAISE[index % PRAISE.length] : result === "tried" ? "Good trying!" : "";
    if (after.length >= ROUND) void say(`${cheer} All done. Well done!`);
    else void say(`${cheer} Now say: ${items[after.length % items.length].text}`, 0.8);
  };

  return (
    <Stage
      theme="speech"
      label={`${sound.letter} sound`}
      left={<span className={css.pill}>{finished ? "All done" : `${index + 1} of ${ROUND}`}</span>}
      right={
        <span style={{ display: "flex", gap: "8px" }}>
          <SoundPill />
          <Pill onClick={onClose} style={{ color: "#B91C1C" }}><Square size={14} fill="currentColor" /> {finished ? "Close" : "Stop"}</Pill>
        </span>
      }
    >
      {finished ? (
        <>
          <div style={{ textAlign: "center", marginTop: "10px" }}>
            <Penguin happy height={240} />
            <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>Great talking!</h1>
            {right > 0 && <div className={css.pop} role="img" aria-label={`${right} ${right === 1 ? "star" : "stars"}`} style={{ fontSize: "2.2rem" }}>{"⭐".repeat(right)}</div>}
          </div>
          {right >= ROUND - 1 && level + 1 < sound.levels.length && (
            <BigButton tone="green" onClick={() => onLevel(level + 1)}>Try: {sound.levels[level + 1].name.toLowerCase()}</BigButton>
          )}
          <BigButton tone="coral" onClick={() => setResults([])}>Practise again</BigButton>
          <BigButton tone="plain" onClick={onClose}>Close</BigButton>
        </>
      ) : (
        <>
          <Meter value={index} max={ROUND} color="#C93F24" track="#FFD9CB" />
          <div className={css.card} style={{ textAlign: "center" }}>
            <div key={index} className={css.pop} aria-hidden style={{ fontSize: "6rem", lineHeight: 1.2 }}>{item.icon}</div>
            <h1 style={{ fontSize: "2.5rem", fontWeight: 800 }}>{item.text}</h1>
            {item.parts && <div style={{ fontSize: "1.3rem" }}>{item.parts}</div>}
            <Pill onClick={() => void say(item.text, 0.65)} style={{ marginTop: "8px", background: "#FFE6DC", boxShadow: "none" }}><Volume2 size={18} /> Hear it</Pill>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <Penguin height={84} />
            <p>Look at each other and say it together. {sound.tip}</p>
          </div>
          <Recorder key={index} word={level > 0 ? item.text : null} />
          <h2 style={{ fontSize: "1.1rem", textAlign: "center" }}>How did your child do?</h2>
          <BigButton tone="green" onClick={() => answer("done")}>⭐ Said it!</BigButton>
          <div style={{ display: "flex", gap: "10px" }}>
            <BigButton tone="yellow" onClick={() => answer("tried")}>Nearly</BigButton>
            <BigButton tone="plain" onClick={() => answer("skipped")}>Later</BigButton>
          </div>
        </>
      )}
    </Stage>
  );
}

const HEARD: Record<Heard, (word: string) => string> = {
  yes: (word) => `Penguin heard “${word}”! 🎉`,
  unsure: () => "Penguin wasn't sure. You know best.",
  blocked: () => "The microphone is off for this app. You can practise without it.",
  failed: () => "Penguin can't listen right now. You can practise without it.",
};

/** `word` is what Penguin can listen for; null for single sounds, which phones don't recognise. */
function Recorder({ word }: { word: string | null }) {
  const { state, url, start, stop } = useRecorder();
  const audio = useRef<HTMLAudioElement>(null);
  const hints = listening.useValue() && word !== null && canListen();
  const [heard, setHeard] = useState<Heard | "listening" | null>(null);
  const cancel = useRef<(() => void) | null>(null);
  const stopListening = () => {
    cancel.current?.();
    cancel.current = null;
    setHeard((h) => (h === "listening" ? null : h));
  };
  useEffect(() => () => cancel.current?.(), []);
  const listen = () => {
    if (word === null) return;
    stopVoice(); // or it would hear Penguin
    audio.current?.pause();
    setHeard("listening");
    cancel.current = listenFor(word, setHeard);
  };
  useEffect(() => onAlert(() => {
    stop();
    stopListening();
    audio.current?.pause();
  }));
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "10px" }}>
        {state === "recording" ? (
          <Pill onClick={stop} style={{ color: "#B91C1C" }}><Square size={16} fill="currentColor" /> Stop recording</Pill>
        ) : (
          <Pill disabled={state === "starting"} onClick={() => { stopVoice(); stopListening(); audio.current?.pause(); void start(); }}><Mic size={18} /> {url ? "Record again" : "Record"}</Pill>
        )}
        {url && <Pill onClick={() => { stopVoice(); audio.current?.play().catch(console.error); }}><Play size={18} /> Listen</Pill>}
        {hints && <Pill disabled={state !== "idle" && state !== "blocked"} aria-pressed={heard === "listening"} onClick={heard === "listening" ? stopListening : listen}><Ear size={18} /> {heard === "listening" ? "Listening…" : "Penguin listens"}</Pill>}
      </div>
      {url && <audio ref={audio} src={url} />}
      {word !== null && heard && heard !== "listening" && <p role="status" style={{ fontWeight: 700, marginTop: "6px" }}>{HEARD[heard](word)}</p>}
      <p role="status" style={{ fontSize: "0.85rem", marginTop: "6px" }}>{state === "blocked" ? "The microphone is off for this app. You can practise without it." : "Recordings are not saved."}</p>
    </div>
  );
}
