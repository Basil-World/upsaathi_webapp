import { mutation } from "./_generated/server";
import { v } from "convex/values";
import { queueSpeech } from "./speaker";
import { STORIES, storyById } from "./storyData";

const isStoryText = (text: string) => STORIES.some((s) => s.pages.some((p) => p.text === text));

/** Asks the teddy to read one page. Follow it with health.getCommand. */
export const readPage = mutation({
  args: { story: v.string(), page: v.number() },
  handler: async (ctx, args) => {
    const text = storyById(args.story)?.pages[args.page]?.text;
    if (!text) throw new Error("There is no such page");
    return await queueSpeech(ctx, { text });
  },
});

/** Cancels pages the teddy hasn't fetched yet. A page it is already reading can't be stopped. */
export const cancelPages = mutation({
  args: { ids: v.array(v.id("hardware_commands")) },
  handler: async (ctx, args) => {
    for (const id of args.ids.slice(0, 10)) {
      const command = await ctx.db.get(id);
      const waiting = command?.status === "generating" || command?.status === "pending";
      // Only stories: this must never be able to cancel a reminder
      if (command && waiting && isStoryText(command.payload)) await ctx.db.patch(id, { status: "cancelled" });
    }
  },
});
