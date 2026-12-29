import { phoneSetting } from "./phoneSetting";
import { stopVoice } from "./voice";

// Penguin's voice in the games, on or off. Stories always read aloud.
const muted = phoneSetting("upsaathi_play_muted");

export const isMuted = muted.get;
export const useMuted = muted.useValue;
export function setMuted(on: boolean) {
  muted.set(on);
  if (on) stopVoice();
}
