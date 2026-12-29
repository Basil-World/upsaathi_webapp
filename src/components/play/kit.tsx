"use client";

import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import css from "./play.module.css";

type Tone = "blue" | "yellow" | "green" | "coral" | "plain";
const toneClass = (tone: Tone) => `${css.button} ${tone === "blue" ? "" : css[tone]}`;

export function BigButton({ tone = "blue", href, ...props }: { tone?: Tone; href?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  if (href) return <Link href={href} className={toneClass(tone)}>{props.children}</Link>;
  return <button type="button" {...props} className={toneClass(tone)} />;
}

export function Pill({ href, ...props }: { href?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  if (href) return <Link href={href} className={css.pill} aria-label={props["aria-label"]}>{props.children}</Link>;
  return <button type="button" {...props} className={css.pill} />;
}

export function Penguin({ height, happy }: { height: number; happy?: boolean }) {
  return (
    <Image
      src={happy ? "/play/penguin-happy.webp" : "/play/penguin.webp"}
      alt=""
      width={Math.round((height * 455) / 720)}
      height={height}
      unoptimized // already small
      priority
      className={happy ? css.cheer : css.bob}
      style={{ flexShrink: 0 }}
    />
  );
}

export function Meter({ value, max, color = "#FFC83D", track = "#DCEAF9" }: { value: number; max: number; color?: string; track?: string }) {
  return (
    <div aria-hidden style={{ height: "10px", borderRadius: "9px", backgroundColor: track, overflow: "hidden" }}>
      <div style={{ width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%`, height: "100%", borderRadius: "9px", backgroundColor: color, transition: "width 0.3s" }} />
    </div>
  );
}

/** Title row of a game's page. */
export function PlayHeader({ title, back, right }: { title: string; back: string; right?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <Pill href={back} aria-label="Back"><ChevronLeft size={20} style={{ margin: "0 -5px" }} /></Pill>
      <h1 style={{ flex: 1, fontSize: "1.5rem", fontWeight: 800 }}>{title}</h1>
      {right}
    </div>
  );
}

export function Page({ theme, children }: { theme?: "speech" | "night"; children: React.ReactNode }) {
  return <div className={`${css.world} ${theme ? css[theme] : ""}`}><div className={css.page}>{children}</div></div>;
}

/** Full screen for a running game or story. */
export function Stage({ theme, label, left, right, children }: { theme?: "speech" | "night"; label: string; left: React.ReactNode; right: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    // The page behind must not scroll along
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <div role="dialog" aria-modal="true" aria-label={label} className={`${css.world} ${css.overlay} ${theme ? css[theme] : ""}`}>
      <div className={css.stage}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>{left}{right}</div>
        {children}
      </div>
    </div>
  );
}

/** Keeps the screen on while a game or story runs, where the phone allows it. */
export function useScreenOn(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) void got.release();
        else lock = got;
      } catch {
        // battery saver: the screen turns off as usual
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask); // the phone drops it when the app is hidden
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [on]);
}

export { css as playCss };
