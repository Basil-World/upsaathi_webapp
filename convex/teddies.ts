import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { cleanCode, fingerprint, newCode, newKey } from "./codes";

// Teddies, made by the team in the Convex dashboard (Functions -> teddies -> Run function):
//   teddies:create   {"label": "Teddy 2"}                  a new teddy
//   teddies:create   {"label": "Teddy 1", "first": true}   the teddy whose data is already here
//   teddies:newSecrets {"label": "Teddy 2"}                when a sticker is lost or a key leaked
// Each shows the code for the sticker and the key for the firmware once. They can't be read later.

const secrets = v.object({ stickerCode: v.string(), deviceKey: v.string() });

async function make() {
  const stickerCode = newCode();
  const deviceKey = newKey();
  return {
    shown: { stickerCode, deviceKey },
    stored: { codeHash: await fingerprint(cleanCode(stickerCode)), keyHash: await fingerprint(deviceKey) },
  };
}

export const create = internalAction({
  args: { label: v.string(), first: v.optional(v.boolean()) },
  returns: secrets,
  handler: async (ctx, args) => {
    const { shown, stored } = await make();
    await ctx.runMutation(internal.teddies.save, { ...args, ...stored });
    return shown;
  },
});

export const newSecrets = internalAction({
  args: { label: v.string() },
  returns: secrets,
  handler: async (ctx, args) => {
    const { shown, stored } = await make();
    await ctx.runMutation(internal.teddies.replaceSecrets, { ...args, ...stored });
    return shown;
  },
});

export const save = internalMutation({
  args: { label: v.string(), first: v.optional(v.boolean()), codeHash: v.string(), keyHash: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const label = args.label.trim();
    if (!label) throw new Error("Give the teddy a label");
    if (await ctx.db.query("teddies").withIndex("by_label", (q) => q.eq("label", label)).first()) throw new Error(`There is already a "${label}"`);
    const first = args.first || undefined;
    if (first && (await ctx.db.query("teddies").withIndex("by_first", (q) => q.eq("first", true)).first())) throw new Error("There is already a first teddy");
    await ctx.db.insert("teddies", { ...args, label, first });
    return null;
  },
});

export const replaceSecrets = internalMutation({
  args: { label: v.string(), codeHash: v.string(), keyHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { label, ...stored }) => {
    const teddy = await ctx.db.query("teddies").withIndex("by_label", (q) => q.eq("label", label)).unique();
    if (!teddy) throw new Error(`There is no "${label}"`);
    await ctx.db.patch(teddy._id, stored);
    return null;
  },
});

/** Which teddy is calling? `key` is the fingerprint of what the device sent. Used by http.ts. */
export const forDevice = internalQuery({
  args: { keyHash: v.optional(v.string()) },
  handler: async (ctx, { keyHash }) => {
    const teddy =
      keyHash === undefined
        ? await ctx.db.query("teddies").withIndex("by_first", (q) => q.eq("first", true)).unique()
        : await ctx.db.query("teddies").withIndex("by_keyHash", (q) => q.eq("keyHash", keyHash)).unique();
    if (!teddy) return keyHash === undefined ? { teddy: undefined, freed: false } : null;
    return { teddy: teddy.first ? undefined : teddy._id, freed: teddy.freed === true };
  },
});
