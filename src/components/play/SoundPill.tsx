"use client";

import { Volume2, VolumeX } from "lucide-react";
import { t, type Key } from "@/i18n";
import { setMuted, useMuted } from "@/utils/playSound";
import { Pill } from "./kit";

/** The games are in English; the welcome pages are in the phone's language (`translated`). */
export function SoundPill({ translated }: { translated?: boolean }) {
  const muted = useMuted();
  const say = (text: Key) => (translated ? t(text) : text);
  return (
    <Pill onClick={() => setMuted(!muted)} aria-pressed={!muted} aria-label={say("Penguin's voice")}>
      {muted ? <VolumeX size={18} /> : <Volume2 size={18} />} {say(muted ? "Off" : "On")}
    </Pill>
  );
}
