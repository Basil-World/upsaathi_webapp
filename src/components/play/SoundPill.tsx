"use client";

import { Volume2, VolumeX } from "lucide-react";
import { setMuted, useMuted } from "@/utils/playSound";
import { Pill } from "./kit";

export function SoundPill() {
  const muted = useMuted();
  return (
    <Pill onClick={() => setMuted(!muted)} aria-pressed={!muted} aria-label="Penguin's voice">
      {muted ? <VolumeX size={18} /> : <Volume2 size={18} />} {muted ? "Off" : "On"}
    </Pill>
  );
}
