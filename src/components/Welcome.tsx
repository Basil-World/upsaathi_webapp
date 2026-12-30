"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { ChevronLeft } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { PhoneNotifications } from "@/components/PhoneNotifications";
import { BigButton, Meter, Penguin, Pill, Stage, playCss as css } from "@/components/play/kit";
import { SoundPill } from "@/components/play/SoundPill";
import { getEmergencyContact, saveEmergencyContact } from "@/utils/emergencyContact";
import { isMuted } from "@/utils/playSound";
import { say, stopVoice } from "@/utils/voice";
import PrivacyLink from "@/components/PrivacyLink";
import { t, type Key } from "@/i18n";

const AGES = Array.from({ length: 18 }, (_, i) => i + 1);
const GAMES: { href: string; icon: string; name: Key; text: Key }[] = [
  { href: "/play/move", icon: "🐻", name: "Move", text: "Jump, stretch and balance" },
  { href: "/play/speech", icon: "🗣️", name: "Talk", text: "Say sounds and words" },
  { href: "/play/stories", icon: "🌙", name: "Listen", text: "Hear a calm story" },
];
const STEPS = ["hello", "name", "age", "contact", "alerts", "game", "done"] as const;
type Step = (typeof STEPS)[number];
const QUESTIONS = STEPS.length - 2;

// What Penguin says aloud. Never the child's name: some phones send speech to an online service.
const SPOKEN: Partial<Record<Step, Key>> = {
  name: "What shall I call your child?",
  age: "How old is your child?",
  contact: "Who should we call in an emergency?",
  alerts: "Shall I tell you when something happens?",
  game: "What shall we play first?",
  done: "Hooray! We are all set.",
};

function Ask({ title, text, happy, children }: { title: string; text?: string; happy?: boolean; children?: React.ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []); // so a screen reader reads each new question
  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <Penguin height={132} happy={happy} />
        <div className={`${css.bubble} ${css.pop}`}>
          <h1 ref={heading} tabIndex={-1} style={{ fontSize: "1.45rem", fontWeight: 800, outline: "none", overflowWrap: "anywhere" }}>{title}</h1>
          {text && <p style={{ marginTop: "4px" }}>{text}</p>}
        </div>
      </div>
      {children}
    </>
  );
}

/** First set-up: Penguin asks one question per page. Only the name is needed; the rest can be skipped. */
export function Welcome({ child }: { child: { name: string; age?: number } | null }) {
  const save = useMutation(api.childProfile.save);
  const [at, setAt] = useState(0);
  const [name, setName] = useState(child?.name ?? "");
  const [age, setAge] = useState(child?.age);
  const [contact, setContact] = useState(getEmergencyContact);
  const [game, setGame] = useState(GAMES[0]);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const step = STEPS[at];
  const called = name.trim();

  useEffect(() => stopVoice, []);

  const go = (to: number) => {
    setState("idle");
    setAt(to);
    stopVoice();
    const words = SPOKEN[STEPS[to]];
    if (!isMuted() && words) void say(t(words));
  };
  const saveChild = async (years: number | undefined) => {
    setState("saving");
    try {
      await save({ name: called, age: years });
      go(at + 1);
    } catch {
      setState("failed");
    }
  };
  const phoneOk = contact.phone.replace(/\D/g, "").length >= 3;
  const next = () => {
    if (step === "name" && !called) return;
    if (step === "age") return void saveChild(age);
    if (step === "contact") {
      if (!phoneOk) return;
      saveEmergencyContact({ name: contact.name.trim(), phone: contact.phone.trim() });
    }
    go(at + 1);
  };
  const skip = () => {
    if (step !== "age") return go(at + 1);
    setAge(undefined);
    void saveChild(undefined);
  };

  const asking = step !== "hello" && step !== "done";
  const ready = step === "name" ? called !== "" : step === "age" ? age !== undefined : step === "contact" ? phoneOk : true;
  return (
    <Stage
      label={t("Set up with Penguin")}
      left={asking ? <Pill onClick={() => go(at - 1)} disabled={state === "saving"} aria-label={t("Back")}><ChevronLeft size={20} style={{ margin: "0 -5px" }} /></Pill> : <span />}
      right={<span style={{ display: "flex", gap: "8px" }}><SoundPill translated />{step !== "done" && <Pill href="/">{t("Not now")}</Pill>}</span>}
    >
      {asking && (
        <div>
          <p role="status" style={{ fontSize: "0.9rem", fontWeight: 700, marginBottom: "6px" }}>{t("Question {at} of {all}", { at, all: QUESTIONS })}</p>
          <Meter value={at} max={QUESTIONS} />
        </div>
      )}
      <form key={step} className={css.slide} onSubmit={(e) => { e.preventDefault(); if (ready && state !== "saving") next(); }} style={{ flex: 1, display: "flex", flexDirection: "column", gap: "16px" }}>
        {step === "hello" && (
          <div style={{ margin: "auto 0", textAlign: "center" }}>
            <div style={{ maxWidth: "280px", margin: "0 auto 12px" }}><LanguageSwitch /></div>
            <Penguin height={230} />
            <h1 style={{ fontSize: "2.1rem", fontWeight: 800 }}>{t("Hi! I'm Penguin 👋")}</h1>
            <p style={{ fontSize: "1.1rem", marginTop: "6px" }}>{t("I play with your child, and the teddy keeps an ear out. Let's get to know each other. It takes about a minute.")}</p>
          </div>
        )}
        {step === "name" && (
          <Ask title={t("What shall I call your child?")} text={t("A nickname is best.")}>
            <input className={css.field} aria-label={t("Name or nickname")} value={name} maxLength={40} autoComplete="off" autoCapitalize="words" enterKeyHint="next" placeholder={t("Name or nickname")} onChange={(e) => setName(e.target.value)} />
            <p style={{ fontSize: "0.9rem" }}><PrivacyLink style={{ color: "#005999", fontWeight: 700 }}>{t("How we handle your data")}</PrivacyLink></p>
          </Ask>
        )}
        {step === "age" && (
          <Ask title={t("How old is {called}?", { called })} text={t("So the games fit just right.")}>
            <div role="group" aria-label={t("Age in years")} style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: "8px" }}>
              {AGES.map((n) => <button key={n} type="button" aria-pressed={age === n} onClick={() => setAge(n)} className={css.choice} style={{ justifyContent: "center", padding: 0, fontSize: "1.25rem" }}>{n}</button>)}
            </div>
            {state === "failed" && <p role="alert" style={{ color: "#B91C1C", fontWeight: 700 }}>{t("That didn't save. Check your connection and try again.")}</p>}
          </Ask>
        )}
        {step === "contact" && (
          <Ask title={t("Who should we call in an emergency?")} text={t("The alarm gets a Call button.")}>
            <input className={css.field} aria-label={t("Their name")} value={contact.name} maxLength={40} autoComplete="off" placeholder={t("Name, e.g. Grandma")} onChange={(e) => setContact({ ...contact, name: e.target.value })} />
            <input className={css.field} aria-label={t("Their phone number")} type="tel" value={contact.phone} maxLength={20} autoComplete="off" enterKeyHint="next" placeholder={t("Phone number")} onChange={(e) => setContact({ ...contact, phone: e.target.value })} />
            <p style={{ fontSize: "0.9rem" }}>{t("🔒 The number stays on this phone only.")}</p>
          </Ask>
        )}
        {step === "alerts" && (
          <Ask title={t("Shall I tell you when something happens?")} text={t("Like crying or a fall, even when the app is closed.")}>
            <PhoneNotifications />
          </Ask>
        )}
        {step === "game" && (
          <Ask title={t("What shall we play first?")} text={t("Ask {called} to pick one!", { called })}>
            <div role="group" aria-label={t("Games")} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              {GAMES.map((g) => (
                <button key={g.href} type="button" aria-pressed={game.href === g.href} onClick={() => setGame(g)} className={css.choice}>
                  <span aria-hidden style={{ fontSize: "2.5rem", lineHeight: 1 }}>{g.icon}</span>
                  <span><span style={{ display: "block", fontSize: "1.2rem", fontWeight: 800 }}>{t(g.name)}</span>{t(g.text)}</span>
                </button>
              ))}
            </div>
          </Ask>
        )}
        {step === "done" && (
          <div style={{ margin: "auto 0", textAlign: "center" }}>
            <div className={css.pop} aria-hidden style={{ fontSize: "2.4rem" }}>🎉 ⭐ 🎉</div>
            <Penguin happy height={250} />
            <h1 style={{ fontSize: "2rem", fontWeight: 800, overflowWrap: "anywhere" }}>{t("Hooray, {called}!", { called })}</h1>
            <p style={{ fontSize: "1.1rem", marginTop: "6px" }}>{t("We're all set. You can change anything in Profile.")}</p>
          </div>
        )}
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
          {step === "done" ? (
            <>
              <BigButton tone="yellow" href={game.href}>{game.icon} {t("Let's play")}</BigButton>
              <BigButton tone="plain" href="/">{t("Go to Home")}</BigButton>
            </>
          ) : (
            <BigButton type="submit" tone={step === "hello" ? "yellow" : "blue"} disabled={!ready || state === "saving"}>{state === "saving" ? t("Saving…") : step === "hello" ? t("Let's begin") : t("Next")}</BigButton>
          )}
          {(step === "age" || step === "contact") && <BigButton tone="plain" onClick={skip} disabled={state === "saving"}>{t("Skip")}</BigButton>}
        </div>
      </form>
    </Stage>
  );
}
