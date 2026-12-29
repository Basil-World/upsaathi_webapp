import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import { requireScope, type Scope } from "./access";

const MAX_NAME = 40;
const MAX_AGE = 18;

const childOf = async (ctx: QueryCtx, scope: Scope) =>
  await ctx.db.query("child_profile").withIndex("by_teddy", (q) => q.eq("teddy", scope)).first();

/** The child this app is about; null until a caregiver fills it in. */
export const get = query({
  args: {},
  handler: async (ctx) => {
    const profile = await childOf(ctx, await requireScope(ctx));
    return profile && { name: profile.name, age: profile.age };
  },
});

export const save = mutation({
  args: { name: v.string(), age: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const name = args.name.trim();
    if (!name || name.length > MAX_NAME) throw new Error(`Enter a name of up to ${MAX_NAME} letters`);
    const { age } = args;
    if (age !== undefined && !(Number.isInteger(age) && age >= 0 && age <= MAX_AGE)) throw new Error(`Enter an age from 0 to ${MAX_AGE}`);
    const existing = await childOf(ctx, scope);
    if (existing) await ctx.db.patch(existing._id, { name, age });
    else await ctx.db.insert("child_profile", { teddy: scope, name, age });
  },
});
