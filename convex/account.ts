import { ConvexError, v } from "convex/values";
import { components, internal } from "./_generated/api";
import { action, internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { currentUser, loginRequired, membership, requireMember, scopeOf } from "./access";
import { cleanCode, fingerprint, newCode } from "./codes";
import { isCommon } from "./phrases";
import { PRIVACY_VERSION } from "./privacyVersion";

// People and families. The first person to enter the code on a teddy becomes its first parent.
// That code then works for nobody else: others join with an invite code the first parent makes.

const HOUR_MS = 60 * 60 * 1000;
export const MAX_WRONG_CODES = 10; // per person and hour
export const INVITE_LIFETIME_MS = 24 * HOUR_MS;
const MAX_FAMILY = 20;

/** What the app shows first: sign in, enter a code, or the app itself. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    if (!loginRequired()) return { loginRequired: false, user: null, role: null };
    const user = await currentUser(ctx);
    const found = await membership(ctx);
    return { loginRequired: true, user: user && { name: user.name, email: user.email }, role: found?.member.role ?? null };
  },
});

const joinResult = v.union(
  v.object({ ok: v.literal(true) }),
  v.object({ ok: v.literal(false), reason: v.union(v.literal("wrong"), v.literal("too_many"), v.literal("taken"), v.literal("busy"), v.literal("full")) }),
);

/** Enters the code from a teddy, or an invite code. Wrong codes are returned, not thrown, so the tries are counted. */
export const join = mutation({
  args: { code: v.string(), agreed: v.literal(true) },
  returns: joinResult,
  handler: async (ctx, args) => {
    const user = await currentUser(ctx);
    if (!user) throw new ConvexError("Sign in first");
    if (await membership(ctx)) return { ok: true as const };
    const no = (reason: "wrong" | "too_many" | "taken" | "busy" | "full") => ({ ok: false as const, reason });

    const now = Date.now();
    const tries = user.wrongCodes && now - user.wrongCodes.since < HOUR_MS ? user.wrongCodes : { count: 0, since: now };
    if (tries.count >= MAX_WRONG_CODES) return no("too_many");

    const codeHash = await fingerprint(cleanCode(args.code));
    const consent = { user: user._id, agreedAt: now, agreedTo: PRIVACY_VERSION };

    const teddy = await ctx.db.query("teddies").withIndex("by_codeHash", (q) => q.eq("codeHash", codeHash)).unique();
    if (teddy) {
      if (teddy.wiping) return no("busy");
      if (await ctx.db.query("members").withIndex("by_teddy", (q) => q.eq("teddy", teddy._id)).first()) return no("taken");
      await ctx.db.insert("members", { ...consent, teddy: teddy._id, role: "first" });
      await ctx.db.patch(teddy._id, { freed: undefined });
      // Phones that were registered before anyone had to sign in could be anybody's
      const phones = await ctx.db.query("push_subscriptions").withIndex("by_teddy", (q) => q.eq("teddy", scopeOf(teddy))).take(100);
      for (const phone of phones) await ctx.db.delete(phone._id);
      return { ok: true as const };
    }

    const invite = await ctx.db.query("invites").withIndex("by_codeHash", (q) => q.eq("codeHash", codeHash)).unique();
    if (invite && invite.expiresAt > now) {
      const family = await ctx.db.query("members").withIndex("by_teddy", (q) => q.eq("teddy", invite.teddy)).take(MAX_FAMILY);
      if (family.length >= MAX_FAMILY) return no("full");
      await ctx.db.insert("members", { ...consent, teddy: invite.teddy, role: "member" });
      await ctx.db.delete(invite._id); // each code lets one person in
      return { ok: true as const };
    }

    await ctx.db.patch(user._id, { wrongCodes: { count: tries.count + 1, since: tries.since } });
    return no("wrong");
  },
});

export const family = query({
  args: {},
  handler: async (ctx) => {
    const { teddy, member } = await requireMember(ctx);
    const members = await ctx.db.query("members").withIndex("by_teddy", (q) => q.eq("teddy", teddy._id)).take(MAX_FAMILY);
    return await Promise.all(
      members.map(async (m) => {
        const user = await ctx.db.get(m.user);
        return { id: m._id, name: user?.name ?? "Family member", email: user?.email ?? "", role: m.role, isMe: m._id === member._id };
      }),
    );
  },
});

async function requireFirstParent(ctx: MutationCtx) {
  const found = await requireMember(ctx);
  if (found.member.role !== "first") throw new ConvexError("Only the first parent can do this");
  return found;
}

// ─── inviting family ─────────────────────────────────────────────────────────

/** Makes a new invite code. The one before it stops working. */
export const createInvite = action({
  args: {},
  returns: v.object({ code: v.string(), expiresAt: v.number() }),
  handler: async (ctx): Promise<{ code: string; expiresAt: number }> => {
    const code = newCode();
    const expiresAt: number = await ctx.runMutation(internal.account.saveInvite, { codeHash: await fingerprint(cleanCode(code)) });
    return { code, expiresAt };
  },
});

export const saveInvite = internalMutation({
  args: { codeHash: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const { teddy } = await requireFirstParent(ctx);
    const old = await ctx.db.query("invites").withIndex("by_teddy", (q) => q.eq("teddy", teddy._id)).take(10);
    for (const invite of old) await ctx.db.delete(invite._id);
    const expiresAt = Date.now() + INVITE_LIFETIME_MS;
    await ctx.db.insert("invites", { teddy: teddy._id, codeHash: args.codeHash, expiresAt });
    return expiresAt;
  },
});

// ─── leaving, removing, deleting ─────────────────────────────────────────────

/** Removes a person completely: name, email, phones and sign-ins. */
async function deletePerson(ctx: MutationCtx, userId: Id<"users">) {
  const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", userId)).unique();
  if (member) await ctx.db.delete(member._id);
  const phones = await ctx.db.query("push_subscriptions").withIndex("by_user", (q) => q.eq("user", userId)).take(100);
  for (const phone of phones) await ctx.db.delete(phone._id);
  if (await ctx.db.get(userId)) await ctx.db.delete(userId);
  await ctx.runMutation(components.authGoogle.provider.deleteUser, { userId });
  const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId });
  await ctx.runMutation(components.auth.public.revokeSessions, { sessionIds: sessions.map((s) => s.sessionId) });
}

/** Deletes my own account. The first parent deletes the whole family's data instead. */
export const leave = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const user = await currentUser(ctx);
    if (!user) throw new ConvexError("Sign in first");
    if ((await membership(ctx))?.member.role === "first") throw new ConvexError("The first parent can only delete everything");
    await deletePerson(ctx, user._id);
    return null;
  },
});

export const removeMember = mutation({
  args: { id: v.id("members") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { teddy, member: mine } = await requireFirstParent(ctx);
    const member = await ctx.db.get(args.id);
    if (!member || member.teddy !== teddy._id || member._id === mine._id) throw new ConvexError("That person isn't in your family");
    await deletePerson(ctx, member.user);
    return null;
  },
});

/** Deletes the child's data and every account in the family, and frees the teddy for a new family. */
export const deleteEverything = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const { teddy } = await requireFirstParent(ctx);
    const members = await ctx.db.query("members").withIndex("by_teddy", (q) => q.eq("teddy", teddy._id)).take(MAX_FAMILY);
    for (const member of members) await deletePerson(ctx, member.user);
    const invites = await ctx.db.query("invites").withIndex("by_teddy", (q) => q.eq("teddy", teddy._id)).take(10);
    for (const invite of invites) await ctx.db.delete(invite._id);
    await ctx.db.patch(teddy._id, { freed: true, wiping: true });
    await ctx.scheduler.runAfter(0, internal.account.wipe, { teddy: teddy._id });
    return null;
  },
});

const BATCH = 50;

// Deletes a freed teddy's rows and files, a batch at a time. Nobody can take the teddy before it ends.
export const wipe = internalMutation({
  args: { teddy: v.id("teddies") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const teddy = await ctx.db.get(args.teddy);
    if (!teddy?.wiping) return null;
    const scope = scopeOf(teddy);
    const removeFile = async (id: Id<"_storage">) => {
      if (await ctx.db.system.get(id)) await ctx.storage.delete(id);
    };
    let left = false;
    const each = async <T extends { _id: Id<TableOf> }>(rows: T[], first?: (row: T) => Promise<void>) => {
      if (rows.length > 0) left = true;
      for (const row of rows) {
        await first?.(row);
        await ctx.db.delete(row._id);
      }
    };

    await each(await ctx.db.query("alerts").withIndex("by_teddy_and_type", (q) => q.eq("teddy", scope)).take(BATCH));
    await each(await ctx.db.query("reminders").withIndex("by_teddy", (q) => q.eq("teddy", scope)).take(BATCH), async (r: Doc<"reminders">) => {
      if (r.scheduledJobId) await ctx.scheduler.cancel(r.scheduledJobId);
      if (r.clip) await removeFile(r.clip.storageId);
    });
    await each(await ctx.db.query("hardware_commands").withIndex("by_teddy", (q) => q.eq("teddy", scope)).take(BATCH), async (c: Doc<"hardware_commands">) => {
      if (c.audioStorageId) await removeFile(c.audioStorageId);
    });
    await each(await ctx.db.query("sign_captures").withIndex("by_teddy_and_createdAt", (q) => q.eq("teddy", scope)).take(BATCH / 5), async (c: Doc<"sign_captures">) => {
      for (const frame of c.frames) await removeFile(frame.storageId);
    });
    await each(await ctx.db.query("sign_classes").withIndex("by_teddy_and_key", (q) => q.eq("teddy", scope)).take(2), async (s: Doc<"sign_classes">) => {
      const samples = await ctx.db.query("sign_samples").withIndex("by_signId", (q) => q.eq("signId", s._id)).take(200);
      for (const sample of samples) await ctx.db.delete(sample._id);
    });
    await each(await ctx.db.query("family_audio").withIndex("by_teddy_and_text_and_voice", (q) => q.eq("teddy", scope)).take(BATCH), async (a: Doc<"family_audio">) => {
      await removeFile(a.storageId);
    });
    await each(await ctx.db.query("device_heartbeats").withIndex("by_teddy_and_deviceId", (q) => q.eq("teddy", scope)).take(BATCH));
    await each(await ctx.db.query("teddy_online_hours").withIndex("by_teddy_and_deviceId_and_hour", (q) => q.eq("teddy", scope)).take(BATCH * 4));
    await each(await ctx.db.query("child_profile").withIndex("by_teddy", (q) => q.eq("teddy", scope)).take(BATCH));
    await each(await ctx.db.query("teddy_settings").withIndex("by_teddy", (q) => q.eq("teddy", scope)).take(BATCH));
    await each(await ctx.db.query("play_records").withIndex("by_teddy", (q) => q.eq("teddy", scope)).take(BATCH * 4));
    await each(await ctx.db.query("device_locations").withIndex("by_teddy_and_deviceId", (q) => q.eq("teddy", scope)).take(BATCH));
    await each(await ctx.db.query("push_subscriptions").withIndex("by_teddy", (q) => q.eq("teddy", scope)).take(BATCH));

    if (scope === undefined) {
      // Clips of its own signs from before they were kept apart
      const clips = await ctx.db.query("device_audio").take(500);
      await each(clips.filter((c) => !isCommon(c.text)).slice(0, BATCH), async (c: Doc<"device_audio">) => removeFile(c.storageId));
    }

    if (left) await ctx.scheduler.runAfter(0, internal.account.wipe, args);
    else await ctx.db.patch(teddy._id, { wiping: undefined });
    return null;
  },
});

type TableOf =
  | "alerts" | "reminders" | "hardware_commands" | "sign_captures" | "sign_classes" | "family_audio" | "device_heartbeats"
  | "teddy_online_hours" | "child_profile" | "teddy_settings" | "play_records" | "device_audio" | "device_locations" | "push_subscriptions";
