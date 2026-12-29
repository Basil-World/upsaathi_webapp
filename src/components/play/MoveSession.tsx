"use client";

import { useEffect, useRef, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import type { Move } from "@/data/moves";
import { useSaveResult } from "@/hooks/usePlay";
import { isMuted } from "@/utils/playSound";
import { say as speak, stopVoice } from "@/utils/voice";
import { BigButton, Meter, Penguin, Pill, Stage, playCss as css, useScreenOn } from "./kit";
import { SoundPill } from "./SoundPill";

const REST_SECONDS = 30;
const RETRIES = 2; // then Penguin offers the easier way

export type Turn = { move: Move; level: number };
type Step = "ready" | "moving" | "result" | "easier" | "praise" | "finished";

const say = (text: string) => {
  if (!isMuted()) void speak(text);
};

/** Every number up to 10, then every fifth, so Penguin keeps up. */
const countsAloud = (n: number, total: number) => total <= 10 || n % 5 === 0 || n === total;

export function MoveSession({ turns, big, onClose }: { turns: Turn[]; big: boolean; onClose: () => void }) {
  const save = useSaveResult();
  const [index, setIndex] = useState(0);
  const [step, setStep] = useState<Step>("ready");
  const [retries, setRetries] = useState(0);
  const [easier, setEasier] = useState(false);
  const [earned, setEarned] = useState(0);
  const { move, level } = turns[index];
  const target = move.levels[level];
  const seconds = (target.measure ?? move.measure) === "seconds";
  const intro = big ? move.lines.introBig : move.lines.intro;
  const next = turns[index + 1];

  useScreenOn(true);
  useEffect(() => stopVoice, []);
  useEffect(() => {
    if (step === "ready") say(intro);
  }, [step, intro]);

  const start = () => {
    setStep("moving");
    say(seconds ? "Ready? Go!" : "Let's count!");
  };
  const result = (outcome: "done" | "tried" | "skipped") => {
    // "tried" after another go has not ended yet, so it is only saved when they stop here
    save({ game: "move", item: move.id, result: outcome, level, easier: easier || undefined, amount: outcome === "done" && !easier ? target.amount : undefined });
  };
  const goOn = () => {
    setRetries(0);
    setEasier(false);
    if (next) {
      setIndex(index + 1);
      setStep("ready");
    } else {
      setStep("finished");
      say(earned > 0 ? "Well done! See you next time." : "Thank you for playing. See you next time.");
    }
  };
  const done = () => {
    result("done");
    setEarned(earned + 1);
    setStep("praise");
    say(move.lines.doneRight);
  };
  const again = () => {
    if (retries >= RETRIES && !easier) {
      setStep("easier");
      say(move.lines.easierTip);
    } else {
      setRetries(retries + 1);
      setStep("moving");
      say(move.lines.tryAgain);
    }
  };

  return (
    <Stage
      label={move.title}
      left={<span className={css.pill}>{step === "finished" ? "All done" : `Move ${index + 1} of ${turns.length}`}</span>}
      right={
        <span style={{ display: "flex", gap: "8px" }}>
          <SoundPill />
          <Pill onClick={onClose} style={{ color: "#B91C1C" }}><Square size={14} fill="currentColor" /> {step === "finished" ? "Close" : "Stop"}</Pill>
        </span>
      }
    >
      {step === "ready" && (
        <>
          <div className={css.card} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <Penguin height={132} />
            <div>
              <div style={{ color: "#1F6FD1", fontWeight: 800 }}>Penguin says</div>
              <h1 style={{ fontSize: "1.4rem", fontWeight: 800 }}>{intro}</h1>
              <Pill onClick={() => void speak(intro)} style={{ marginTop: "8px" }}><Volume2 size={16} /> Listen</Pill>
            </div>
          </div>
          <div className={css.card}>
            <h2 style={{ fontSize: "1.1rem", marginBottom: "6px" }}>{move.icon} {move.title}: {target.text}</h2>
            <ol style={{ listStyle: "none", display: "flex", flexDirection: "column", gap: "6px" }}>
              {move.steps.map((s) => <li key={s.text} style={{ display: "flex", gap: "10px", lineHeight: 1.35 }}><span aria-hidden>{s.icon}</span>{s.text}</li>)}
            </ol>
          </div>
          <SafetyCard move={move} />
          <BigButton onClick={start}>We&apos;re ready!</BigButton>
        </>
      )}

      {step === "moving" && (easier ? (
        <>
          <Says text={move.lines.easierTip} />
          <div className={css.card} style={{ fontSize: "1.1rem" }}>{move.easier}</div>
          <BigButton onClick={() => setStep("result")}>Finished moving</BigButton>
        </>
      ) : seconds ? (
        <Timer key={retries} total={target.amount} onEnd={() => setStep("result")} />
      ) : (
        <Counter key={retries} total={target.amount} unit={move.unit} onEnd={() => setStep("result")} />
      ))}

      {step === "result" && (
        <>
          <div style={{ display: "flex", justifyContent: "center" }}><Penguin height={170} /></div>
          <h1 style={{ textAlign: "center", fontSize: "1.6rem", fontWeight: 800 }}>How did it go?</h1>
          <div className={css.card}>
            <div style={{ fontWeight: 700 }}>Good signs</div>
            {move.checks.map((c) => <div key={c}>👀 {c}</div>)}
          </div>
          <BigButton tone="green" onClick={done}>⭐ Done right!</BigButton>
          <BigButton tone="yellow" onClick={again}>🔁 Try again</BigButton>
          <BigButton tone="plain" onClick={() => { result(retries > 0 || easier ? "tried" : "skipped"); goOn(); }}>{retries > 0 || easier ? "Enough for now" : "Skip this one"}</BigButton>
        </>
      )}

      {step === "easier" && (
        <>
          <Says text={move.lines.easierTip} />
          <div className={css.card}><b>An easier way</b><p>{move.easier}</p></div>
          <BigButton onClick={() => { setEasier(true); setStep("moving"); }}>Try the easier way</BigButton>
          <BigButton tone="plain" onClick={() => { result("tried"); goOn(); }}>Enough for now</BigButton>
        </>
      )}

      {step === "praise" && (
        <>
          <div style={{ textAlign: "center", marginTop: "10px" }}>
            <div className={css.pop} style={{ fontSize: "4.5rem", lineHeight: 1.1 }}>⭐</div>
            <Penguin happy height={250} />
            <h1 style={{ fontSize: "1.8rem", fontWeight: 800 }}>{move.lines.doneRight}</h1>
            <p>You earned 1 star</p>
          </div>
          {next && <Rest key={index} />}
          <BigButton onClick={goOn}>{next ? `Next: ${next.move.title} ${next.move.icon}` : "Finish"}</BigButton>
        </>
      )}

      {step === "finished" && (
        <>
          <div style={{ textAlign: "center", marginTop: "20px" }}>
            <Penguin happy height={270} />
            <h1 style={{ fontSize: "2rem", fontWeight: 800 }}>{earned > 0 ? "Well done!" : "Thank you for playing!"}</h1>
            {earned > 0 && <div style={{ fontSize: "2.4rem" }} role="img" aria-label={`${earned} ${earned === 1 ? "star" : "stars"}`}>{"⭐".repeat(earned)}</div>}
          </div>
          <BigButton onClick={onClose}>Close</BigButton>
        </>
      )}
    </Stage>
  );
}

export function SafetyCard({ move }: { move: Move }) {
  return (
    <div className={css.card} style={{ background: "#FFF6DD", boxShadow: "0 0 0 2px #FFDF8A inset" }}>
      <h2 style={{ fontSize: "1.1rem" }}>⚠️ Safety</h2>
      <ul style={{ paddingLeft: "18px", lineHeight: 1.35 }}>{move.safety.map((s) => <li key={s}>{s}</li>)}</ul>
    </div>
  );
}

function Says({ text }: { text: string }) {
  return (
    <div className={css.card} style={{ display: "flex", alignItems: "center", gap: "14px" }}>
      <Penguin height={132} />
      <h1 style={{ fontSize: "1.4rem", fontWeight: 800 }}>{text}</h1>
    </div>
  );
}

function Ring({ value, total, label }: { value: number; total: number; label: string }) {
  return (
    <div style={{ display: "grid", placeItems: "center", margin: "14px 0" }}>
      <div style={{ width: "240px", height: "240px", borderRadius: "50%", display: "grid", placeItems: "center", background: `conic-gradient(#FFC83D ${(Math.min(value, total) / total) * 360}deg, #DCEAF9 0)` }}>
        <div style={{ width: "194px", height: "194px", borderRadius: "50%", background: "#fff", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontSize: "5rem", fontWeight: 800, lineHeight: 1, color: "#1F6FD1" }}>{value}</div>
          <div>{label}</div>
        </div>
      </div>
    </div>
  );
}

function Counter({ total, unit, onEnd }: { total: number; unit: string; onEnd: () => void }) {
  const [count, setCount] = useState(0);
  const enough = count >= total;
  const add = () => {
    const n = count + 1;
    setCount(n);
    if (n === total) say(`${n}! You did it!`);
    else if (countsAloud(n, total)) say(String(n));
  };
  return (
    <>
      <Says text={enough ? "You did it!" : count === 0 ? "Tap +1 each time" : "Keep going!"} />
      <Ring value={count} total={total} label={`of ${total} ${unit}`} />
      {!enough && <BigButton tone="yellow" onClick={add} style={{ fontSize: "2rem", minHeight: "84px" }}>+1</BigButton>}
      <BigButton tone={enough ? "blue" : "plain"} onClick={onEnd}>Finished moving</BigButton>
    </>
  );
}

function Timer({ total, onEnd }: { total: number; onEnd: () => void }) {
  const [passed, setPassed] = useState(0);
  const end = useRef(onEnd);
  useEffect(() => {
    end.current = onEnd;
  });
  useEffect(() => {
    // From the clock, as phones slow timers down; the first two seconds are for getting in place
    const from = Date.now() + 2000;
    let last = 0;
    const id = setInterval(() => {
      const n = Math.min(total, Math.max(0, Math.floor((Date.now() - from) / 1000)));
      if (n === last) return;
      last = n;
      setPassed(n);
      if (n >= total) {
        clearInterval(id);
        say("And rest!");
        end.current();
      } else if (countsAloud(n, total)) say(String(n));
    }, 200);
    return () => clearInterval(id);
  }, [total]);
  return (
    <>
      <Says text={passed === 0 ? "Ready? Go!" : "Hold on, you're strong!"} />
      <Ring value={passed} total={total} label={`of ${total} seconds`} />
      <BigButton tone="plain" onClick={onEnd}>Stop here</BigButton>
    </>
  );
}

function Rest() {
  const [left, setLeft] = useState(REST_SECONDS);
  useEffect(() => {
    const until = Date.now() + REST_SECONDS * 1000;
    const id = setInterval(() => setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000))), 500);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={css.card}>
      <div style={{ fontWeight: 700, marginBottom: "8px" }}>{left > 0 ? `Rest a little: ${left} seconds` : "Ready when you are"}</div>
      <Meter value={REST_SECONDS - left} max={REST_SECONDS} />
    </div>
  );
}
