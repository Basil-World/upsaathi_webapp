"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import type { Story } from "../../../convex/storyData";
import { useSaveResult } from "@/hooks/usePlay";
import { useTeddyReading } from "@/hooks/useTeddyReading";
import { onAlert, say, stopVoice } from "@/utils/voice";
import { BigButton, Pill, Stage, playCss as css, useScreenOn } from "./kit";

export type Voice = "teddy" | "phone";
const DARK_AFTER_MS = 20_000;
const SLOW_MS = 15_000;

/** Reads a story aloud, turning the pages by itself. Give it key={story.id}. */
export function StoryReader({ story, startWith, childName, onMore, onClose }: { story: Story; startWith: Voice; childName?: string; onMore: () => void; onClose: () => void }) {
  const save = useSaveResult();
  const [page, setPage] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [voice, setVoice] = useState(startWith);
  const [note, setNote] = useState("");
  const [slow, setSlow] = useState(false); // the teddy is taking long to answer
  const [finished, setFinished] = useState(false);
  const [dark, setDark] = useState(false);
  const last = story.pages.length - 1;
  const text = story.pages[page].text;

  const turn = () => {
    if (page < last) return setPage(page + 1);
    setPlaying(false);
    setFinished(true);
    save({ game: "story", item: story.id, result: "done" });
  };
  const teddy = useTeddyReading({
    story,
    page,
    active: playing && voice === "teddy",
    onRead: turn,
    onFail: () => {
      teddy.stop(false);
      setVoice("phone");
      setNote("The teddy didn't answer, so this phone is reading.");
    },
  });

  const [heard, setHeard] = useState<number | null>(null); // page this phone just finished
  useEffect(() => {
    if (!playing || voice !== "phone") return;
    let over = false;
    void say(text, 0.8).then((how) => {
      if (over) return;
      if (how === "ended") setHeard(page);
      else setPlaying(false);
    });
    return () => {
      over = true;
      stopVoice();
    };
  }, [playing, voice, text, page]);
  useEffect(() => {
    if (heard !== page || !playing) return;
    const id = setTimeout(() => {
      setHeard(null);
      turn();
    }, 1200); // a breath between pages
    return () => clearTimeout(id);
  });

  const waiting = playing && voice === "teddy" && !teddy.reading;
  useEffect(() => {
    if (!waiting) return;
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(id);
      setSlow(false);
    };
  }, [waiting, page]);

  const pause = () => {
    setPlaying(false);
    setHeard(null);
    teddy.stop(true);
  };
  const go = (to: number) => {
    setHeard(null);
    teddy.stop(false);
    setPage(to);
  };
  const change = (to: Voice) => {
    setHeard(null);
    teddy.stop(false);
    setNote("");
    setVoice(to);
  };
  // A cry or fall alert pauses the story on both
  useEffect(() => onAlert(() => {
    pause();
    setNote("Paused for an alert.");
  }));

  useScreenOn(!finished);
  useEffect(() => {
    if (!finished || dark) return;
    const id = setTimeout(() => setDark(true), DARK_AFTER_MS);
    return () => clearTimeout(id);
  }, [finished, dark]);

  if (dark) {
    return <button type="button" aria-label="Show the screen again" onClick={() => setDark(false)} style={{ position: "fixed", inset: 0, zIndex: 2000, background: "#000", border: "none" }} />;
  }

  const status = !playing
    ? teddy.reading && voice === "teddy" ? "Paused. The teddy finishes this page first." : "Paused"
    : voice === "phone" ? "This phone is reading" : teddy.reading ? "The teddy is reading" : "Sending the page to the teddy…";

  return (
    <Stage
      theme="night"
      label={story.title}
      left={finished ? <span /> : <Pill onClick={() => change(voice === "teddy" ? "phone" : "teddy")}>{voice === "teddy" ? "🧸 Teddy reads" : "📱 Phone reads"} · Change</Pill>}
      right={<Pill onClick={onClose}><X size={16} /> Close</Pill>}
    >
      {finished ? (
        <div style={{ margin: "auto 0", textAlign: "center", display: "flex", flexDirection: "column", gap: "16px" }}>
          <div aria-hidden style={{ fontSize: "5rem", lineHeight: 1 }}>🌙</div>
          <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>Goodnight{childName ? `, ${childName}` : ""}</h1>
          <p style={{ opacity: 0.85 }}>The screen goes dark in a moment.</p>
          <Pill onClick={onMore} style={{ alignSelf: "center" }}>One more story</Pill>
        </div>
      ) : (
        <>
          <div aria-hidden style={{ flex: "1 1 180px", minHeight: "150px", maxHeight: "300px", borderRadius: "30px", display: "grid", placeItems: "center", fontSize: "6.5rem", background: `radial-gradient(circle at 50% 40%, rgba(255,235,180,0.28), transparent 60%), ${story.color}` }}>
            <span key={page} className={css.bob}>{story.pages[page].art}</span>
          </div>
          <p style={{ fontSize: "1.35rem", fontWeight: 600, lineHeight: 1.45, minHeight: "9.5em" }}>{text}</p>
          <div style={{ textAlign: "center", fontSize: "0.9rem" }}>
            <div role="status">{status}</div>
            {note && <div style={{ color: "#FFE2A0" }}>{note}</div>}
            {waiting && slow && <Pill onClick={() => change("phone")} style={{ margin: "8px auto" }}>📱 Read on this phone now</Pill>}
            <div style={{ opacity: 0.8 }}>Page {page + 1} of {last + 1}</div>
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "22px" }}>
            <Pill aria-label="Page before" disabled={page === 0} onClick={() => go(page - 1)} style={{ height: "56px", opacity: page === 0 ? 0.35 : 1 }}><ChevronLeft /></Pill>
            <div style={{ width: "150px" }}>
              <BigButton tone="yellow" onClick={() => (playing ? pause() : (setNote(""), setPlaying(true)))}>{playing ? <><Pause size={20} fill="currentColor" /> Pause</> : <><Play size={20} fill="currentColor" /> Read on</>}</BigButton>
            </div>
            <Pill aria-label="Next page" disabled={page === last} onClick={() => go(page + 1)} style={{ height: "56px", opacity: page === last ? 0.35 : 1 }}><ChevronRight /></Pill>
          </div>
        </>
      )}
    </Stage>
  );
}
