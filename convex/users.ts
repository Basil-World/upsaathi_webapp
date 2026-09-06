import { query, mutation } from "./_generated/server";
import { v } from "convex/values";

export const getUser = query({
  args: {},
  handler: async (ctx) => {
    const user = await ctx.db.query("users").first();
    if (!user) {
      return {
        name: "Hadi jafrai",
        email: "hadijafari.official@gmail.com",
        role: "Product designer",
        location: "Madrid, spain"
      };
    }
    return user;
  },
});
