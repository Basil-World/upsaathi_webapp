import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError, v } from "convex/values";
import { internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

// Who may see what. Every row that belongs to a family carries `teddy`. The first teddy's rows
// have none: they were saved before there were families, and its firmware sends no key.
//
// Switches (Convex dashboard -> Settings -> Environment Variables):
//   LOGIN_REQUIRED=true      people must sign in; until then everyone uses the first teddy
//   TEDDY_KEY_REQUIRED=true  the first teddy must send its key too (see http.ts)

/** Whose rows: a teddy's id, or undefined for the first teddy. */
export type Scope = Id<"teddies"> | undefined;
export const vScope = v.optional(v.id("teddies"));

export const loginRequired = () => process.env.LOGIN_REQUIRED === "true";

export const scopeOf = (teddy: Doc<"teddies">): Scope => (teddy.first ? undefined : teddy._id);

export async function currentUser(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const id = await getAuthUserId(ctx);
  return id && (await ctx.db.get(id));
}

export type Membership = { user: Doc<"users">; member: Doc<"members">; teddy: Doc<"teddies"> };

/** The signed-in person and their teddy, or null. One person has one teddy for now. */
export async function membership(ctx: QueryCtx): Promise<Membership | null> {
  const user = await currentUser(ctx);
  if (!user) return null;
  const member = await ctx.db.query("members").withIndex("by_user", (q) => q.eq("user", user._id)).unique();
  const teddy = member && (await ctx.db.get(member.teddy));
  return member && teddy ? { user, member, teddy } : null;
}

export async function requireMember(ctx: QueryCtx): Promise<Membership> {
  const found = await membership(ctx);
  if (!found) throw new ConvexError("Sign in to see this");
  return found;
}

/** Use in every function the app calls: refuses strangers and says whose rows to use. */
export async function requireScope(ctx: QueryCtx): Promise<Scope> {
  return loginRequired() ? scopeOf((await requireMember(ctx)).teddy) : undefined;
}

type Owned = { [T in keyof ScopedDocs]: T }[keyof ScopedDocs];
type ScopedDocs = Pick<{ [T in "alerts" | "reminders" | "hardware_commands" | "sign_captures" | "sign_classes"]: Doc<T> }, "alerts" | "reminders" | "hardware_commands" | "sign_captures" | "sign_classes">;

/** A row by its id, or null when it is missing or another family's. */
export async function getOwn<T extends Owned>(ctx: QueryCtx | MutationCtx, scope: Scope, id: Id<T>): Promise<Doc<T> | null> {
  const row = (await ctx.db.get(id)) as (Doc<T> & { teddy?: Id<"teddies"> }) | null;
  return row && row.teddy === scope ? row : null;
}

/** For actions, which can't read the database themselves. */
export const check = internalQuery({
  args: {},
  handler: async (ctx) => {
    await requireScope(ctx);
    return null;
  },
});
