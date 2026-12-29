"use node";

import { action, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v } from "convex/values";
import { pushKind } from "./push";
import { vScope } from "./access";
import { generateVAPIDKeys, sendNotification, WebPushError } from "web-push";

const SUBJECT = "https://upsaathi-webapp.vercel.app"; // who sends these, required by the push services
const KEEP_TRYING_S = 60 * 60; // a phone that is off still gets the alert if it is back within the hour
const TIMEOUT_MS = 10_000;
const RETRY_AFTER_MS = [5_000, 30_000];

// `tag`: a newer notification with the same tag replaces the older one on the phone
const MESSAGES = {
  cry_detection: { title: "Crying detected", body: "Please check on your child.", url: "/cry-detection" },
  fall_detection: { title: "Fall detected", body: "Please check on your child right away.", url: "/fall-detection" },
  fall_unanswered: { title: "Fall not checked yet", body: "Nobody has answered this fall alert.", url: "/fall-detection", tag: "fall_detection" },
  teddy_offline: { title: "Teddy is offline", body: "You won't get cry or fall alerts. Check its power and Wi-Fi.", url: "/devices", tag: "teddy_connection" },
  teddy_online: { title: "Teddy is back", body: "It is listening again.", url: "/", tag: "teddy_connection" },
  reminder_missed: { title: "The teddy missed a reminder", body: "It was offline at the time:", url: "/reminders" },
  test: { title: "Notifications are on", body: "You'll be told about crying and falls here.", url: "/profile" },
};

/** The key a phone needs to turn notifications on. Made the first time it is asked for. */
export const publicKey = action({
  args: {},
  handler: async (ctx): Promise<string> => {
    await ctx.runQuery(internal.access.check, {});
    const existing = await ctx.runQuery(internal.push.getKeys, {});
    if (existing) return existing.publicKey;
    return await ctx.runMutation(internal.push.saveKeys, generateVAPIDKeys());
  },
});

export const send = internalAction({
  args: {
    teddy: vScope,
    kind: pushKind,
    timestamp: v.number(),
    endpoint: v.optional(v.string()), // only this phone (tests and retries)
    attempt: v.optional(v.number()),
    detail: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const keys = await ctx.runQuery(internal.push.getKeys, {});
    if (!keys) return;
    const phones = await ctx.runQuery(internal.push.listPhones, { teddy: args.teddy, endpoint: args.endpoint });
    const message = MESSAGES[args.kind];
    const body = args.detail ? `${message.body} ${args.detail}` : message.body;
    const payload = JSON.stringify({ tag: args.kind, ...message, body, timestamp: args.timestamp });
    const attempt = args.attempt ?? 0;

    await Promise.all(
      phones.map(async ({ endpoint, p256dh, auth }) => {
        try {
          await sendNotification({ endpoint, keys: { p256dh, auth } }, payload, {
            vapidDetails: { subject: SUBJECT, publicKey: keys.publicKey, privateKey: keys.privateKey },
            TTL: KEEP_TRYING_S,
            urgency: "high", // wakes a sleeping phone
            timeout: TIMEOUT_MS,
          });
        } catch (e) {
          const status = e instanceof WebPushError ? e.statusCode : undefined;
          if (status === 404 || status === 410) {
            // The phone turned notifications off or removed the app
            await ctx.runMutation(internal.push.removePhone, { endpoint });
            return;
          }
          console.error(`Notification failed (${new URL(endpoint).hostname}, status ${status ?? "none"}): ${e instanceof Error ? e.message : e}`);
          const temporary = status === undefined || status === 429 || status >= 500;
          if (temporary && attempt < RETRY_AFTER_MS.length) {
            await ctx.scheduler.runAfter(RETRY_AFTER_MS[attempt], internal.pushNode.send, { ...args, endpoint, attempt: attempt + 1 });
          }
        }
      }),
    );
  },
});
