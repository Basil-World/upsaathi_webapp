"use node";

import { action, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, type Infer } from "convex/values";
import { pushKind } from "./push";
import { vScope } from "./access";
import type { Language } from "./language";
import { generateVAPIDKeys, sendNotification, WebPushError } from "web-push";

const SUBJECT = "https://upsaathi-webapp.vercel.app"; // who sends these, required by the push services
const KEEP_TRYING_S = 60 * 60; // a phone that is off still gets the alert if it is back within the hour
const TIMEOUT_MS = 10_000;
const RETRY_AFTER_MS = [5_000, 30_000];

// `tag`: a newer notification with the same tag replaces the older one on the phone
const MESSAGES: Record<Infer<typeof pushKind>, Record<Language, { title: string; body: string }> & { url: string; tag?: string }> = {
  cry_detection: {
    en: { title: "Crying detected", body: "Please check on your child." },
    ml: { title: "കരച്ചിൽ കേട്ടു", body: "കുട്ടിയെ ഒന്ന് നോക്കൂ." },
    url: "/cry-detection",
  },
  fall_detection: {
    en: { title: "Fall detected", body: "Please check on your child right away." },
    ml: { title: "വീഴ്ച കണ്ടെത്തി", body: "കുട്ടിയെ ഉടനെ നോക്കൂ." },
    url: "/fall-detection",
  },
  fall_unanswered: {
    en: { title: "Fall not checked yet", body: "Nobody has answered this fall alert." },
    ml: { title: "വീഴ്ച ഇതുവരെ ആരും നോക്കിയിട്ടില്ല", body: "വീണെന്ന അറിയിപ്പിന് ആരും മറുപടി നൽകിയില്ല." },
    url: "/fall-detection", tag: "fall_detection",
  },
  teddy_offline: {
    en: { title: "Teddy is offline", body: "You won't get cry or fall alerts. Check its power and Wi-Fi." },
    ml: { title: "ടെഡി ഓഫ്‌ലൈനാണ്", body: "കരച്ചിലോ വീഴ്ചയോ അറിയിക്കാൻ കഴിയില്ല. ചാർജും വൈഫൈയും നോക്കൂ." },
    url: "/devices", tag: "teddy_connection",
  },
  teddy_online: {
    en: { title: "Teddy is back", body: "It is listening again." },
    ml: { title: "ടെഡി തിരിച്ചെത്തി", body: "ടെഡി വീണ്ടും ശ്രദ്ധിക്കുന്നുണ്ട്." },
    url: "/", tag: "teddy_connection",
  },
  reminder_missed: {
    en: { title: "The teddy missed a reminder", body: "It was offline at the time:" },
    ml: { title: "ടെഡിക്ക് ഒരു ഓർമ്മപ്പെടുത്തൽ പറയാനായില്ല", body: "ആ സമയത്ത് ടെഡി ഓഫ്‌ലൈനായിരുന്നു:" },
    url: "/reminders",
  },
  test: {
    en: { title: "Notifications are on", body: "You'll be told about crying and falls here." },
    ml: { title: "അറിയിപ്പുകൾ ഓണാണ്", body: "കരച്ചിലും വീഴ്ചയും ഇവിടെ അറിയിക്കും." },
    url: "/profile",
  },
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
    const { url, tag = args.kind, ...languages } = MESSAGES[args.kind];
    const payloadIn = (language: Language) => {
      const { title, body } = languages[language];
      return JSON.stringify({ tag, title, body: args.detail ? `${body} ${args.detail}` : body, url, timestamp: args.timestamp, language });
    };
    const attempt = args.attempt ?? 0;

    await Promise.all(
      phones.map(async ({ endpoint, p256dh, auth, language = "en" }) => {
        try {
          await sendNotification({ endpoint, keys: { p256dh, auth } }, payloadIn(language), {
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
