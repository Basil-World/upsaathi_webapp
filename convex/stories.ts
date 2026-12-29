import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { getOwn, requireScope } from "./access";
import { queueSpeech } from "./speaker";
import { STORIES, storyById } from "./storyData";

const isStoryText = (text: string) => STORIES.some((s) => s.pages.some((p) => p.text === text));

// So nobody can keep the teddy talking without end
const LIMIT_WINDOW_MS = 10 * 60 * 1000;
export const MAX_PAGES = 60;

/** Asks the teddy to read one page. Follow it with health.getCommand. */
export const readPage = mutation({
  args: { story: v.string(), page: v.number() },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    const text = storyById(args.story)?.pages[args.page]?.text;
    if (!text) throw new Error("There is no such page");
    const recent = await ctx.db
      .query("hardware_commands")
      .withIndex("by_teddy", (q) => q.eq("teddy", scope).gt("_creationTime", Date.now() - LIMIT_WINDOW_MS))
      .order("desc")
      .take(300);
    if (recent.filter((c) => isStoryText(c.payload)).length >= MAX_PAGES) {
      throw new Error("The teddy has read a lot of pages. Try again in a few minutes.");
    }
    return await queueSpeech(ctx, scope, { text });
  },
});

/** Cancels pages the teddy hasn't fetched yet. A page it is already reading can't be stopped. */
export const cancelPages = mutation({
  args: { ids: v.array(v.id("hardware_commands")) },
  handler: async (ctx, args) => {
    const scope = await requireScope(ctx);
    for (const id of args.ids.slice(0, 10)) {
      const command = await getOwn(ctx, scope, id);
      const waiting = command?.status === "generating" || command?.status === "pending";
      // Only stories: this must never be able to cancel a reminder
      if (command && waiting && isStoryText(command.payload)) await ctx.db.patch(id, { status: "cancelled" });
    }
  },
});
