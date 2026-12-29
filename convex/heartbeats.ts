import type { MutationCtx } from "./_generated/server";
import { notifyPhones } from "./push";
import { TEDDY_DEVICE_ID } from "./teddyId";

const HOUR_MS = 60 * 60 * 1000;
const hourOf = (ms: number) => Math.floor(ms / HOUR_MS) * HOUR_MS;

export async function upsertHeartbeat(
  ctx: MutationCtx,
  args: { deviceId: string; source: string; rssi?: number; firmware?: string; uptimeMs?: number },
) {
  const existing = await ctx.db
    .query("device_heartbeats")
    .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
    .unique();
  const now = Date.now();
  const fields = { ...args, lastSeen: now };
  if (args.deviceId === TEDDY_DEVICE_ID) await recordOnlineHour(ctx, args.deviceId, hourOf(now));
  if (existing) {
    if (existing.offlineNotifiedAt !== undefined) await notifyPhones(ctx, "teddy_online", now);
    await ctx.db.patch(existing._id, { ...fields, offlineNotifiedAt: undefined });
  } else {
    await ctx.db.insert("device_heartbeats", fields);
  }
}

// At most one write per hour, however often the teddy checks in
async function recordOnlineHour(ctx: MutationCtx, deviceId: string, hour: number) {
  const recorded = await ctx.db
    .query("teddy_online_hours")
    .withIndex("by_deviceId_and_hour", (q) => q.eq("deviceId", deviceId).eq("hour", hour))
    .first();
  if (!recorded) await ctx.db.insert("teddy_online_hours", { deviceId, hour });
}
