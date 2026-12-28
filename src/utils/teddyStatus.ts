import { TEDDY_DEVICE_ID } from "../../convex/heartbeats";

// The teddy board (microphone, motion sensor, speaker) checks in every ~10 s, but not
// while it plays a message, so allow a minute before calling it offline.
export const TEDDY_ONLINE_MS = 60_000;

type Device = { deviceId: string; lastSeen: number };
export type TeddyStatus = "checking" | "online" | "offline" | "never";

/** Only the real teddy counts: laptops testing the API check in under other names. */
export const findTeddy = <D extends Device>(devices: D[]) => devices.find((d) => d.deviceId === TEDDY_DEVICE_ID);

/** Is the teddy able to detect cries and falls right now? */
export function teddyStatus(devices: Device[] | undefined, now: number): { status: TeddyStatus; lastSeen?: number } {
  if (!devices) return { status: "checking" };
  const teddy = findTeddy(devices);
  if (!teddy) return { status: "never" };
  return { status: now - teddy.lastSeen < TEDDY_ONLINE_MS ? "online" : "offline", lastSeen: teddy.lastSeen };
}
