import { query } from "./_generated/server";

// The app has no sign-in yet; returns the first user record, or null.
export const getUser = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("users").first();
  },
});
