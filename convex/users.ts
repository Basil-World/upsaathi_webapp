import { vGoogleProfile } from "@convex-dev/auth/methods/google/server";
import { internalMutation } from "./_generated/server";
import { v, type Infer } from "convex/values";

// Called by Convex Auth. Only the name and email are kept, so a family can see who is in it.
const google = v.object({ name: v.literal("google"), profile: vGoogleProfile });

const detailsOf = ({ profile }: Infer<typeof google>) => {
  const email = profile.email?.slice(0, 200) ?? "";
  return { name: (profile.name?.trim() || email.split("@")[0] || "Family member").slice(0, 80), email };
};

export const createUserGoogle = internalMutation({
  args: { method: google },
  returns: v.id("users"),
  handler: async (ctx, args) => await ctx.db.insert("users", detailsOf(args.method)),
});

export const onSignInGoogle = internalMutation({
  args: { method: google, userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.userId, detailsOf(args.method));
    return null;
  },
});
