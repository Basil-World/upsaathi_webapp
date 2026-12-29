/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import authTest from "@convex-dev/auth/test";
import googleTest from "@convex-dev/auth/components/google/test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, components, internal } from "./_generated/api";
import { INVITE_LIFETIME_MS, MAX_WRONG_CODES } from "./account";
import { NOT_RECOGNISED_SPEECH } from "./phrases";

const modules = import.meta.glob("./**/*.ts");
const START = new Date("2026-12-29T10:00:00Z").getTime();
const MIN = 60_000;
const HOUR = 60 * MIN;

function setup() {
  const t = convexTest(schema, modules);
  authTest.registerCore(t);
  googleTest.registerGoogleOauth(t);
  return t;
}
type T = ReturnType<typeof setup>;

/** Someone who has signed in with Google. */
async function person(t: T, name: string) {
  const user = await t.run((ctx) => ctx.db.insert("users", { name, email: `${name.toLowerCase()}@example.com` }));
  const tokens = await t.run((ctx) =>
    ctx.runMutation(components.auth.public._internal_dangerous_signIn, {
      claims: { method: "google", profile: {} }, componentPath: "authGoogle", userId: user,
      accessTokenTtlSeconds: 60, refreshInactivityTimeoutSeconds: 86400, sessionMaxLifetimeSeconds: 86400,
    }),
  );
  return Object.assign(t.withIdentity(authTest.sessionIdentity(tokens)), { user });
}
const join = (who: Pick<T, "mutation">, code: string) => who.mutation(api.account.join, { code, agreed: true });

/** Two teddies, each with its first parent. The first one holds the rows without `teddy`. */
async function twoFamilies(t: T) {
  const one = await t.action(internal.teddies.create, { label: "Teddy 1", first: true });
  const two = await t.action(internal.teddies.create, { label: "Teddy 2" });
  const asha = await person(t, "Asha");
  const ravi = await person(t, "Ravi");
  expect(await join(asha, one.stickerCode)).toEqual({ ok: true });
  expect(await join(ravi, two.stickerCode)).toEqual({ ok: true });
  return { one, two, asha, ravi };
}
const post = (t: T, path: string, body: object = {}, key?: string) =>
  t.fetch(path, { method: "POST", body: JSON.stringify(body), headers: key ? { "x-teddy-key": key } : {} });
const PHONE = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "key", auth: "secret" };
const REMINDER = { title: "Cough syrup", time: "10:30", date: "Today", type: "Important", icon: "💊", fireAt: START + 30 * MIN };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  vi.stubEnv("LOGIN_REQUIRED", "true");
  vi.stubEnv("CONVEX_CLOUD_URL", "https://some-deployment.convex.cloud");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("getting in", () => {
  test("the first person with the teddy's code becomes its first parent, and the code then works for nobody else", async () => {
    const t = setup();
    const { stickerCode } = await t.action(internal.teddies.create, { label: "Teddy 1", first: true });
    const asha = await person(t, "Asha");
    expect(await asha.query(api.account.me, {})).toEqual({ loginRequired: true, user: { name: "Asha", email: "asha@example.com" }, role: null });
    expect(await join(asha, stickerCode.toLowerCase().replaceAll("-", " "))).toEqual({ ok: true });
    expect((await asha.query(api.account.me, {})).role).toBe("first");
    expect(await join(await person(t, "Ravi"), stickerCode)).toEqual({ ok: false, reason: "taken" });
  });

  test("codes and keys are stored as fingerprints only", async () => {
    const t = setup();
    const { stickerCode, deviceKey } = await t.action(internal.teddies.create, { label: "Teddy 1" });
    const stored = JSON.stringify(await t.run((ctx) => ctx.db.query("teddies").collect()));
    expect(stored).not.toContain(stickerCode.replaceAll("-", ""));
    expect(stored).not.toContain(deviceKey);
  });

  test("an invite lets one person in, once, and not after a day", async () => {
    const t = setup();
    const { asha } = await twoFamilies(t);
    const old = await asha.action(api.account.createInvite, {});
    const { code } = await asha.action(api.account.createInvite, {});
    const meera = await person(t, "Meera");
    expect(await join(meera, old.code)).toEqual({ ok: false, reason: "wrong" }); // replaced by the newer one
    expect(await join(meera, code)).toEqual({ ok: true });
    expect(await asha.query(api.account.family, {})).toMatchObject([{ name: "Asha", role: "first", isMe: true }, { name: "Meera", role: "member", isMe: false }]);
    expect(await join(await person(t, "Stranger"), code)).toEqual({ ok: false, reason: "wrong" });
    const late = await asha.action(api.account.createInvite, {});
    vi.setSystemTime(START + INVITE_LIFETIME_MS + 1000);
    expect(await join(await person(t, "Late"), late.code)).toEqual({ ok: false, reason: "wrong" });
  });

  test("guessing codes is stopped, even with the right one, until an hour has passed", async () => {
    const t = setup();
    const { stickerCode } = await t.action(internal.teddies.create, { label: "Teddy 1" });
    const guesser = await person(t, "Guesser");
    for (let i = 0; i < MAX_WRONG_CODES; i++) expect(await join(guesser, `AAAA-${i}`)).toEqual({ ok: false, reason: "wrong" });
    expect(await join(guesser, stickerCode)).toEqual({ ok: false, reason: "too_many" });
    vi.setSystemTime(START + HOUR + 1000);
    expect(await join(guesser, stickerCode)).toEqual({ ok: true });
  });

  test("only the first parent invites and removes", async () => {
    const t = setup();
    const { asha, ravi } = await twoFamilies(t);
    const meera = await person(t, "Meera");
    await join(meera, (await asha.action(api.account.createInvite, {})).code);
    await expect(meera.action(api.account.createInvite, {})).rejects.toThrow("first parent");
    const [mine, hers] = await asha.query(api.account.family, {});
    await expect(meera.mutation(api.account.removeMember, { id: mine.id })).rejects.toThrow("first parent");
    await expect(ravi.mutation(api.account.removeMember, { id: hers.id })).rejects.toThrow("isn't in your family");
    await meera.mutation(api.push.subscribe, PHONE);
    await asha.mutation(api.account.removeMember, { id: hers.id });
    await expect(meera.query(api.alerts.getAlerts, {})).rejects.toThrow("Sign in");
    expect(await t.run((ctx) => ctx.db.query("push_subscriptions").collect())).toEqual([]);
    expect(await t.run((ctx) => ctx.db.get(meera.user))).toBeNull();
  });
});

describe("strangers", () => {
  // Anyone may call these: signing in itself, and what works without an account
  const OPEN = ["account:me", "account:join", "account:leave", "auth:*", "health:ping", "push:unsubscribe"];
  const id = "x" as never;
  const CALLS: Record<string, object> = {
    "account:family": {}, "account:createInvite": {}, "account:removeMember": { id }, "account:deleteEverything": {},
    "alerts:getAlerts": {}, "alerts:getCryHistory": {}, "alerts:getFallHistory": {}, "alerts:resolveAlert": { id }, "alerts:setOutcome": { id, outcome: "tired" }, "alerts:resolveAllOfType": { type: "cry_detection" },
    "teddyLanguage:get": {}, "teddyLanguage:set": { language: "ml" },
    "childProfile:get": {}, "childProfile:save": { name: "A" },
    "health:getSystemStatus": {}, "health:sendTestSound": {}, "health:getCommand": { id }, "health:cancelPendingTestCommands": {}, "health:testSensorEndpoint": { kind: "cry" },
    "location:getLatest": {}, "play:record": { game: "move", item: "bunny", result: "done" }, "play:recent": { since: 0 },
    "push:isSubscribed": { endpoint: "x" }, "push:subscribe": PHONE, "push:sendTest": { endpoint: "x" }, "pushNode:publicKey": {},
    "reminders:getReminders": {}, "reminders:addReminder": REMINDER, "reminders:updateReminder": { id, ...REMINDER }, "reminders:deleteReminder": { id }, "reports:detections": { since: 0 },
    "signCamera:requestCapture": {}, "signCamera:recentCaptures": {}, "signCamera:pipelineStatus": {}, "signCamera:checkSignService": {}, "signCamera:pendingForPhone": {},
    "signCamera:claimReading": { captureId: id, clientId: "c" }, "signCamera:submitReading": { captureId: id, clientId: "c", photos: [] }, "signCamera:failReading": { captureId: id, clientId: "c", error: "e" },
    "signs:listSigns": {}, "signs:createSign": { name: "A" }, "signs:updateSign": { signId: id }, "signs:deleteSign": { signId: id }, "signs:clearSamples": { signId: id }, "signs:addPhoneSamples": { signId: id, samples: [] }, "signs:importStarterSigns": {},
    "stories:readPage": { story: "sleepy-moon", page: 0 }, "stories:cancelPages": { ids: [] },
  };
  const TABLE: Record<string, "alerts" | "reminders" | "hardware_commands" | "sign_captures" | "sign_classes" | "members"> = { account: "members", alerts: "alerts", reminders: "reminders", health: "hardware_commands", signCamera: "sign_captures", signs: "sign_classes" };

  test("are refused by every function the app can call", async () => {
    const t = setup();
    // Real ids, so that nothing is refused only because the id is wrong
    const ids = await t.run(async (ctx) => {
      const teddy = await ctx.db.insert("teddies", { label: "x", first: true, codeHash: "a", keyHash: "b" });
      const user = await ctx.db.insert("users", { name: "A", email: "a" });
      return {
        members: await ctx.db.insert("members", { user, teddy, role: "first", agreedAt: 0, agreedTo: "" }),
        alerts: await ctx.db.insert("alerts", { type: "cry_detection", message: "", timestamp: START, resolved: false }),
        reminders: await ctx.db.insert("reminders", { ...REMINDER, isActive: true }),
        hardware_commands: await ctx.db.insert("hardware_commands", { action: "play_voice", payload: "Hi", status: "pending", timestamp: START }),
        sign_captures: await ctx.db.insert("sign_captures", { deviceId: "teddy-001", source: "app", status: "recognizing", requestedFrames: 1, intervalMs: 1, frames: [], createdAt: START }),
        sign_classes: await ctx.db.insert("sign_classes", { name: "A", key: "a", speak: "A", sampleCount: 0, createdAt: START }),
      };
    });
    const noFamily = await person(t, "Nobody");
    const untested: string[] = [];
    for (const [path, load] of Object.entries(modules)) {
      if (path.includes(".test.") || path.includes("_generated") || path.includes(".config")) continue;
      const file = path.slice(2, -3);
      for (const [name, fn] of Object.entries((await load()) as Record<string, { isPublic?: boolean; isQuery?: boolean; isMutation?: boolean } | undefined>)) {
        if (!fn?.isPublic || OPEN.includes(`${file}:${name}`) || OPEN.includes(`${file}:*`)) continue;
        const args = CALLS[`${file}:${name}`];
        if (!args) {
          untested.push(`${file}:${name}`);
          continue;
        }
        const real = Object.fromEntries(Object.entries(args).map(([k, value]) => [k, value === "x" && ["id", "signId", "captureId"].includes(k) ? ids[TABLE[file]] : value]));
        const kind = fn.isQuery ? "query" : fn.isMutation ? "mutation" : "action";
        const ref = (api as unknown as Record<string, Record<string, never>>)[file][name];
        for (const who of [t, noFamily]) await expect((who[kind] as (f: never, a: object) => Promise<unknown>)(ref, real), `${file}:${name}`).rejects.toThrow("Sign in to see this");
      }
    }
    expect(untested, "add new public functions to CALLS").toEqual([]);
  });

  test("while signing in isn't required, everyone uses the first teddy as before", async () => {
    vi.stubEnv("LOGIN_REQUIRED", "");
    const t = setup();
    await post(t, "/api/cry-detected");
    expect(await t.query(api.alerts.getAlerts, {})).toHaveLength(1);
    expect(await t.query(api.account.me, {})).toEqual({ loginRequired: false, user: null, role: null });
  });
});

describe("two families", () => {
  test("each sees only its own teddy's data", async () => {
    const t = setup();
    const { two, asha, ravi } = await twoFamilies(t);
    const key = two.deviceKey;
    await post(t, "/api/cry-detected"); // old firmware: the first teddy
    await post(t, "/api/fall-detected", {}, key);
    await post(t, "/api/location", { lat: 11, lng: 75 }, key);
    await t.fetch("/api/hardware-sync", { headers: { "x-teddy-key": key } });
    await ravi.mutation(api.childProfile.save, { name: "Kid 2" });
    await ravi.mutation(api.play.record, { game: "move", item: "bunny", result: "done", level: 2, amount: 8, easier: true });
    expect(await ravi.query(api.play.recent, { since: 0 })).toEqual([{ id: expect.any(String), at: expect.any(Number), game: "move", item: "bunny", result: "done", level: 2, amount: 8, easier: true }]);
    await ravi.mutation(api.reminders.addReminder, REMINDER);
    await ravi.mutation(api.signs.createSign, { name: "Water" });
    await asha.mutation(api.signs.createSign, { name: "Water" }); // names only clash within a family

    expect((await asha.query(api.alerts.getAlerts, {})).map((a) => a.type)).toEqual(["cry_detection"]);
    expect((await ravi.query(api.alerts.getAlerts, {})).map((a) => a.type)).toEqual(["fall_detection"]);
    expect(await asha.query(api.location.getLatest, {})).toBeNull();
    expect(await ravi.query(api.location.getLatest, {})).toMatchObject({ position: { lat: 11 } });
    expect((await asha.query(api.health.getSystemStatus, {})).devices).toEqual([]);
    expect((await ravi.query(api.health.getSystemStatus, {})).devices).toHaveLength(1);
    expect(await asha.query(api.childProfile.get, {})).toBeNull();
    expect(await asha.query(api.play.recent, { since: 0 })).toEqual([]);
    expect(await asha.query(api.reminders.getReminders, {})).toEqual([]);
    expect((await asha.query(api.reports.detections, { since: 0 })).falls).toEqual([]);
    expect(await ravi.query(api.reports.detections, { since: 0 })).toMatchObject({ cries: [], falls: [{ checked: false }], onlineHours: [START] });
    expect(await asha.query(api.signs.listSigns, {})).toHaveLength(1);
  });

  test("can't use each other's ids", async () => {
    const t = setup();
    const { two, asha, ravi } = await twoFamilies(t);
    await post(t, "/api/cry-detected", {}, two.deviceKey);
    const [alert] = await ravi.query(api.alerts.getAlerts, {});
    const reminder = await ravi.mutation(api.reminders.addReminder, REMINDER);
    const command = await ravi.mutation(api.health.sendTestSound, {});
    const signId = await ravi.mutation(api.signs.createSign, { name: "Water" });
    await expect(asha.mutation(api.alerts.resolveAlert, { id: alert._id })).rejects.toThrow("no longer exists");
    await expect(asha.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "tired" })).rejects.toThrow("no longer exists");
    await expect(asha.mutation(api.reminders.updateReminder, { id: reminder, ...REMINDER })).rejects.toThrow("no longer exists");
    await asha.mutation(api.reminders.deleteReminder, { id: reminder });
    await asha.mutation(api.signs.deleteSign, { signId });
    await expect(asha.mutation(api.signs.updateSign, { signId, name: "x" })).rejects.toThrow("not found");
    await expect(asha.mutation(api.signs.addPhoneSamples, { signId, samples: [] })).rejects.toThrow("not found");
    await expect(asha.mutation(api.signCamera.requestCapture, { teachSignId: signId })).rejects.toThrow("not found");
    expect(await asha.query(api.health.getCommand, { id: command })).toBeNull();
    expect(await ravi.query(api.reminders.getReminders, {})).toHaveLength(1);
    expect(await ravi.query(api.signs.listSigns, {})).toHaveLength(1);
  });

  test("speech, photos and notifications go to the right teddy and phones", async () => {
    const t = setup();
    const { one, two, asha, ravi } = await twoFamilies(t);
    await asha.mutation(api.push.subscribe, PHONE);
    const fetchNext = async (key?: string) => (await (await t.fetch("/api/hardware-sync", { headers: key ? { "x-teddy-key": key } : {} })).json()) as { hasCommand: boolean; id?: string };
    const id = await ravi.mutation(api.health.sendTestSound, { payload: "Hi Ravi" });
    await t.run((ctx) => ctx.db.patch(id, { status: "pending", audio_url: "https://x" }));
    expect(await fetchNext()).toEqual({ hasCommand: false });
    expect(await fetchNext(one.deviceKey)).toEqual({ hasCommand: false });
    expect(await fetchNext(two.deviceKey)).toMatchObject({ hasCommand: true, id });
    expect((await post(t, "/api/hardware-ack", { id })).status).toBe(404);
    expect((await post(t, "/api/hardware-ack", { id }, two.deviceKey)).status).toBe(200);

    const capture = await ravi.mutation(api.signCamera.requestCapture, {});
    const trigger = (key?: string) => t.fetch("/api/camera-trigger", { headers: { "x-device-id": "teddy-001", ...(key ? { "x-teddy-key": key } : {}) } });
    expect((await trigger()).status).toBe(204);
    expect(await (await trigger(two.deviceKey)).json()).toMatchObject({ sequence_id: capture });

    await post(t, "/api/fall-detected", {}, two.deviceKey); // nobody in that family has a phone registered
    const sent = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((j) => j.name.startsWith("pushNode")));
    expect(sent).toEqual([]);
    await post(t, "/api/fall-detected");
    expect(await t.query(internal.push.listPhones, {})).toHaveLength(1);
  });

  test("a wrong key is refused, and a missing one once keys are required", async () => {
    const t = setup();
    await twoFamilies(t);
    expect((await post(t, "/api/cry-detected", {}, "wrong")).status).toBe(401);
    vi.stubEnv("TEDDY_KEY_REQUIRED", "true");
    for (const path of ["/api/cry-detected", "/api/fall-detected", "/api/location", "/api/heartbeat", "/api/hardware-ack"]) expect((await post(t, path)).status, path).toBe(401);
    for (const path of ["/api/hardware-sync", "/api/device-bundle", "/api/camera-trigger"]) expect((await t.fetch(path, {})).status, path).toBe(401);
    expect((await post(t, "/api/camera-snapshot")).status).toBe(401);
    expect(await t.run((ctx) => ctx.db.query("alerts").collect())).toEqual([]);
  });
});

describe("deleting", () => {
  test("the first parent deletes everything of this family only, and frees the teddy", async () => {
    const t = setup();
    const { one, two, asha, ravi } = await twoFamilies(t);
    for (const [who, key] of [[asha, one.deviceKey], [ravi, two.deviceKey]] as const) {
      await post(t, "/api/cry-detected", {}, key);
      await post(t, "/api/location", { lat: 11, lng: 75 }, key);
      await t.fetch("/api/hardware-sync", { headers: { "x-teddy-key": key } });
      await who.mutation(api.childProfile.save, { name: "Kid" });
      await who.mutation(api.teddyLanguage.set, { language: "ml" });
      await who.mutation(api.play.record, { game: "move", item: "bunny", result: "done" });
      const reminderId = await who.mutation(api.reminders.addReminder, REMINDER);
      await who.mutation(api.signs.importStarterSigns, {});
      const teddy = (await t.run((ctx) => ctx.db.get(reminderId)))!.teddy;
      await t.run(async (ctx) => {
        const file = () => ctx.storage.store(new Blob(["x"]));
        await ctx.db.patch(reminderId, { clip: { text: "x", voice: "x", storageId: await file() } });
        await ctx.db.insert("family_audio", { teddy, text: "my words", voice: "x", storageId: await file() });
        await ctx.db.insert("hardware_commands", { teddy, action: "play_voice", payload: "x", status: "sent", timestamp: START, audioStorageId: await file() });
        await ctx.db.insert("sign_captures", { teddy, deviceId: "teddy-001", source: "app", status: "done", requestedFrames: 1, intervalMs: 1, frames: [{ storageId: await file(), index: 1, size: 1, receivedAt: START }], createdAt: START });
      });
    }
    await t.run(async (ctx) => {
      await ctx.db.insert("device_audio", { text: NOT_RECOGNISED_SPEECH, voice: "x", storageId: await ctx.storage.store(new Blob(["x"])), createdAt: 0 });
      await ctx.db.insert("device_audio", { text: "our own sign", voice: "x", storageId: await ctx.storage.store(new Blob(["x"])), createdAt: 0 });
    });
    const meera = await person(t, "Meera");
    await join(meera, (await asha.action(api.account.createInvite, {})).code);
    await expect(meera.mutation(api.account.deleteEverything, {})).rejects.toThrow("first parent");
    await expect(asha.mutation(api.account.leave, {})).rejects.toThrow("delete everything");

    await asha.mutation(api.account.deleteEverything, {});
    expect(await join(await person(t, "Early"), one.stickerCode)).toEqual({ ok: false, reason: "busy" });
    await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(1000));

    const TABLES = ["alerts", "reminders", "hardware_commands", "sign_captures", "sign_classes", "family_audio", "device_heartbeats", "teddy_online_hours", "child_profile", "teddy_settings", "play_records", "device_locations", "push_subscriptions"] as const;
    const left = await t.run(async (ctx) => {
      const out: Record<string, number[]> = {};
      for (const table of TABLES) {
        const rows = await ctx.db.query(table).collect();
        out[table] = [rows.filter((r) => r.teddy === undefined).length, rows.filter((r) => r.teddy !== undefined).length];
      }
      return { out, clips: (await ctx.db.query("device_audio").collect()).map((c) => c.text), people: (await ctx.db.query("users").collect()).map((u) => u.name), files: (await ctx.db.system.query("_storage").collect()).length, samples: await ctx.db.query("sign_samples").collect(), signs: (await ctx.db.query("sign_classes").collect()).map((s) => s._id) };
    });
    for (const table of TABLES) expect(left.out[table][0], table).toBe(0);
    for (const table of TABLES) if (table !== "push_subscriptions") expect(left.out[table][1], `${table} of the other family`).toBeGreaterThan(0);
    expect(left.clips).toEqual([NOT_RECOGNISED_SPEECH]); // shared by everyone
    expect(left.people).toEqual(["Ravi", "Early"]);
    expect(left.files).toBe(5); // the other family's four, and the shared clip
    expect(left.samples.every((s) => left.signs.includes(s.signId))).toBe(true);
    await expect(meera.query(api.alerts.getAlerts, {})).rejects.toThrow("Sign in");

    // Until a new family takes it, nothing is stored about whoever holds the teddy
    expect((await post(t, "/api/location", { lat: 1, lng: 1 })).status).toBe(200);
    expect(await (await t.fetch("/api/hardware-sync", {})).json()).toMatchObject({ hasCommand: false });
    expect(await t.run(async (ctx) => (await ctx.db.query("device_locations").collect()).length)).toBe(1);
    const next = await person(t, "Next");
    expect(await join(next, one.stickerCode)).toEqual({ ok: true });
    await post(t, "/api/cry-detected");
    expect(await next.query(api.alerts.getAlerts, {})).toHaveLength(1);
  });

  test("someone who leaves is forgotten; the family's data stays", async () => {
    const t = setup();
    const { asha } = await twoFamilies(t);
    const meera = await person(t, "Meera");
    await join(meera, (await asha.action(api.account.createInvite, {})).code);
    const id = await asha.mutation(api.reminders.addReminder, REMINDER);
    await t.mutation(internal.reminders.fire, { reminderId: id });
    const [alert] = await meera.query(api.alerts.getAlerts, {});
    await meera.mutation(api.alerts.setOutcome, { id: alert._id, outcome: "given" });
    expect((await asha.query(api.reports.detections, { since: 0 })).medicine).toMatchObject([{ outcome: "given", answeredBy: "Meera" }]);
    await meera.mutation(api.account.leave, {});
    const [answer] = (await asha.query(api.reports.detections, { since: 0 })).medicine;
    expect(answer.outcome).toBe("given");
    expect(answer.answeredBy).toBeUndefined();
    expect(await asha.query(api.account.family, {})).toHaveLength(1);
  });

  test("phones registered before signing in was needed stop getting alerts once the teddy has a family", async () => {
    vi.stubEnv("LOGIN_REQUIRED", "");
    const t = setup();
    await t.mutation(api.push.subscribe, PHONE);
    vi.stubEnv("LOGIN_REQUIRED", "true");
    const { asha } = await twoFamilies(t);
    expect(await asha.query(api.push.isSubscribed, { endpoint: PHONE.endpoint })).toBe(false);
  });
});
