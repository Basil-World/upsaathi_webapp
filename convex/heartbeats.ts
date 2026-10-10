import type { MutationCtx } from "./_generated/server";

export async function upsertHeartbeat(
  ctx: MutationCtx,
  args: { deviceId: string; source: string; rssi?: number; firmware?: string; uptimeMs?: number },
) {
  const existing = await ctx.db
    .query("device_heartbeats")
    .withIndex("by_deviceId", (q) => q.eq("deviceId", args.deviceId))
    .unique();
  const fields = { ...args, lastSeen: Date.now() };
  if (existing) {
    await ctx.db.patch(existing._id, fields);
  } else {
    await ctx.db.insert("device_heartbeats", fields);
  }
}
