import { internalMutation, internalQuery, mutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getOwn, requireScope, vScope, type Scope } from "./access";
import { languageOf, localize } from "./language";
import { STARTER_ASPECT, STARTER_SIGNS } from "./signTemplates";

// Custom signs: each sign has a name, what the teddy says, and examples (21 hand
// points each) taught from the teddy camera or a phone. The whole set is sent to the
// sign service with every recognition, so a new sign works as soon as it has examples.

export const MAX_SIGNS = 200;
export const MAX_SAMPLES_PER_SIGN = 100;
// Most recent examples per sign sent to the service (keeps the request small)
const SAMPLES_SENT_PER_SIGN = 60;

const point = v.object({ x: v.number(), y: v.number() });
const sampleInput = v.object({ landmarks: v.array(point), aspect: v.number() });

const keyOf = (name: string) => name.trim().toLowerCase();

function cleanName(name: string): string {
  const n = name.trim().replace(/\s+/g, " ");
  if (!n || n.length > 60) throw new Error("Sign name must be 1-60 characters");
  return n;
}

function cleanSpeak(speak: string | undefined, name: string): string {
  const s = (speak ?? "").trim().replace(/\s+/g, " ");
  if (s.length > 200) throw new Error("What the teddy says must be at most 200 characters");
  return s || name;
}

function validSample(s: { landmarks: { x: number; y: number }[]; aspect: number }): boolean {
  return (
    s.landmarks.length === 21 &&
    Number.isFinite(s.aspect) &&
    s.aspect > 0.2 &&
    s.aspect < 5 &&
    s.landmarks.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) < 10 && Math.abs(p.y) < 10)
  );
}

// Inserts valid samples up to the per-sign cap; returns how many were stored.
export async function storeSamples(
  ctx: MutationCtx,
  signId: Id<"sign_classes">,
  samples: { landmarks: { x: number; y: number }[]; aspect: number }[],
  source: string,
  captureId?: Id<"sign_captures">,
): Promise<number> {
  const sign = await ctx.db.get(signId);
  if (!sign) throw new Error("Sign not found");
  const room = Math.max(0, MAX_SAMPLES_PER_SIGN - sign.sampleCount);
  const good = samples.filter(validSample).slice(0, room);
  const now = Date.now();
  for (const s of good) {
    await ctx.db.insert("sign_samples", {
      signId,
      landmarks: s.landmarks.map((p) => ({ x: p.x, y: p.y })),
      aspect: s.aspect,
      source,
      captureId,
      createdAt: now,
    });
  }
  await ctx.db.patch(signId, { sampleCount: sign.sampleCount + good.length });
  return good.length;
}

const signsOf = async (ctx: QueryCtx, scope: Scope) =>
  await ctx.db.query("sign_classes").withIndex("by_teddy_and_key", (q) => q.eq("teddy", scope)).take(MAX_SIGNS);

// ─── app ─────────────────────────────────────────────────────────────────────

export const listSigns = query({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    const signs = await signsOf(ctx, scope);
    return signs
      .map((s) => ({ _id: s._id, name: s.name, speak: s.speak, sampleCount: s.sampleCount, createdAt: s.createdAt }))
      .sort((a, b) => a.name.localeCompare(b.name));
  },
});

export const createSign = mutation({
  args: { name: v.string(), speak: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const name = cleanName(args.name);
    const existing = await ctx.db
      .query("sign_classes")
      .withIndex("by_teddy_and_key", (q) => q.eq("teddy", scope).eq("key", keyOf(name)))
      .unique();
    if (existing) throw new Error(`A sign called "${existing.name}" already exists`);
    const count = (await signsOf(ctx, scope)).length;
    if (count >= MAX_SIGNS) throw new Error(`At most ${MAX_SIGNS} signs`);
    return await ctx.db.insert("sign_classes", {
      teddy: scope,
      name,
      key: keyOf(name),
      speak: cleanSpeak(args.speak, name),
      sampleCount: 0,
      createdAt: Date.now(),
    });
  },
});

export const updateSign = mutation({
  args: { signId: v.id("sign_classes"), name: v.optional(v.string()), speak: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const sign = await getOwn(ctx, scope, args.signId);
    if (!sign) throw new Error("Sign not found");
    const name = args.name === undefined ? sign.name : cleanName(args.name);
    if (keyOf(name) !== sign.key) {
      const clash = await ctx.db
        .query("sign_classes")
        .withIndex("by_teddy_and_key", (q) => q.eq("teddy", scope).eq("key", keyOf(name)))
        .unique();
      if (clash) throw new Error(`A sign called "${clash.name}" already exists`);
    }
    await ctx.db.patch(sign._id, {
      name,
      key: keyOf(name),
      speak: args.speak === undefined ? sign.speak : cleanSpeak(args.speak, name),
    });
  },
});

// Deletes the sign's examples (all of them fit in one transaction: at most MAX_SAMPLES_PER_SIGN).
async function deleteSamples(ctx: MutationCtx, signId: Id<"sign_classes">) {
  const samples = await ctx.db
    .query("sign_samples")
    .withIndex("by_signId", (q) => q.eq("signId", signId))
    .take(MAX_SAMPLES_PER_SIGN + 50);
  for (const s of samples) await ctx.db.delete(s._id);
}

export const deleteSign = mutation({
  args: { signId: v.id("sign_classes") },
  handler: async (ctx, args) => {
    if (!(await getOwn(ctx, await requireScope(ctx), args.signId))) return;
    await deleteSamples(ctx, args.signId);
    await ctx.db.delete(args.signId);
  },
});

export const clearSamples = mutation({
  args: { signId: v.id("sign_classes") },
  handler: async (ctx, args) => {
    if (!(await getOwn(ctx, await requireScope(ctx), args.signId))) throw new Error("Sign not found");
    await deleteSamples(ctx, args.signId);
    await ctx.db.patch(args.signId, { sampleCount: 0 });
  },
});

// Examples recorded with the phone camera (MediaPipe runs in the browser).
export const addPhoneSamples = mutation({
  args: { signId: v.id("sign_classes"), samples: v.array(sampleInput) },
  handler: async (ctx, args) => {
    if (!(await getOwn(ctx, await requireScope(ctx), args.signId))) throw new Error("Sign not found");
    if (args.samples.length > 30) throw new Error("At most 30 examples at a time");
    const stored = await storeSamples(ctx, args.signId, args.samples, "phone");
    if (stored === 0) throw new Error(`No examples stored (invalid, or the sign already has ${MAX_SAMPLES_PER_SIGN})`);
    return stored;
  },
});

// One-time import of the 15 starter signs; only when there are no signs yet.
export const importStarterSigns = mutation({
  args: {},
  handler: async (ctx) => {
    const scope = await requireScope(ctx);
    if ((await signsOf(ctx, scope)).length > 0) throw new Error("Signs already exist");
    for (const s of STARTER_SIGNS) {
      const signId = await ctx.db.insert("sign_classes", {
        teddy: scope,
        name: s.name,
        key: keyOf(s.name),
        speak: s.name,
        sampleCount: 0,
        createdAt: Date.now(),
      });
      await storeSamples(
        ctx,
        signId,
        s.examples.map((ex) => ({ landmarks: ex.map(([x, y]) => ({ x, y })), aspect: STARTER_ASPECT })),
        "starter",
      );
    }
    return STARTER_SIGNS.length;
  },
});

// "Gun" was a starter sign once and doesn't belong in a child's list. Run by crons.ts; a sign
// of that name without starter examples was made by a caregiver, and stays.
export const removeStarterGun = internalMutation({
  args: {},
  handler: async (ctx) => {
    const sign = await ctx.db
      .query("sign_classes")
      .withIndex("by_teddy_and_key", (q) => q.eq("teddy", undefined).eq("key", "gun")) // newer families never got it
      .unique();
    if (!sign) return false;
    const samples = await ctx.db
      .query("sign_samples")
      .withIndex("by_signId", (q) => q.eq("signId", sign._id))
      .take(MAX_SAMPLES_PER_SIGN);
    if (!samples.some((s) => s.source === "starter")) return false;
    await deleteSamples(ctx, sign._id);
    await ctx.db.delete(sign._id);
    return true;
  },
});

// ─── recognition ─────────────────────────────────────────────────────────────

export type SignSet = {
  name: string;
  speak: string;
  samples: { landmarks: { x: number; y: number }[]; aspect: number }[];
}[];

// The sign set used for recognition: signs with at least one example, in the teddy's language.
export async function loadSignSet(ctx: QueryCtx, scope: Scope): Promise<SignSet> {
  const signs = await signsOf(ctx, scope);
  const language = await languageOf(ctx, scope);
  const out: SignSet = [];
  for (const sign of signs) {
    if (sign.sampleCount === 0) continue;
    const samples = await ctx.db
      .query("sign_samples")
      .withIndex("by_signId", (q) => q.eq("signId", sign._id))
      .order("desc")
      .take(SAMPLES_SENT_PER_SIGN);
    if (samples.length === 0) continue;
    out.push({
      name: sign.name,
      speak: localize(sign.speak, language),
      samples: samples.map((s) => ({ landmarks: s.landmarks, aspect: s.aspect })),
    });
  }
  return out;
}

export const getSignSet = internalQuery({
  args: { teddy: vScope },
  handler: async (ctx, args) => loadSignSet(ctx, args.teddy),
});

export const saveTaughtSamples = internalMutation({
  args: {
    signId: v.id("sign_classes"),
    captureId: v.id("sign_captures"),
    samples: v.array(sampleInput),
  },
  handler: async (ctx, args) => {
    if (!(await ctx.db.get(args.signId))) return 0;
    return await storeSamples(ctx, args.signId, args.samples, "teddy", args.captureId);
  },
});
