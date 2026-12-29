/// <reference types="vite/client" />
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { api, internal } from "./_generated/api";
import { isPushEndpoint } from "./push";

const modules = import.meta.glob("./**/*.ts");
const PHONE = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "key", auth: "secret" };

const post = (t: ReturnType<typeof convexTest>, kind: "cry" | "fall", body: object = {}) =>
  t.fetch(`/api/${kind}-detected`, { method: "POST", body: JSON.stringify(body) });
// What was queued for sending. The timers are fake, so nothing is really sent.
const queued = (t: ReturnType<typeof convexTest>) =>
  t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.name.startsWith("pushNode")).map((job) => job.args[0]));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("phone notifications", () => {
  test("a new cry and a new fall each notify once; repeats don't", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.push.subscribe, PHONE);
    await post(t, "fall");
    await post(t, "fall");
    await post(t, "cry");
    await post(t, "cry");
    expect((await queued(t)).map((a) => a.kind)).toEqual(["fall_detection", "cry_detection"]);
  });

  test("sensor tests from the Devices page never notify", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.push.subscribe, PHONE);
    await post(t, "fall", { message: "[STATUS TEST] fall" });
    expect(await queued(t)).toEqual([]);
  });

  test("nothing is queued when no phone has notifications on", async () => {
    const t = convexTest(schema, modules);
    await post(t, "fall");
    expect(await queued(t)).toEqual([]);
  });

  test("turning on twice keeps one entry, turning off removes it", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.push.subscribe, PHONE);
    await t.mutation(api.push.subscribe, { ...PHONE, auth: "new" });
    expect(await t.query(internal.push.listPhones, {})).toMatchObject([{ auth: "new" }]);
    expect(await t.query(api.push.isSubscribed, { endpoint: PHONE.endpoint })).toBe(true);
    await t.mutation(api.push.unsubscribe, { endpoint: PHONE.endpoint });
    expect(await t.query(api.push.isSubscribed, { endpoint: PHONE.endpoint })).toBe(false);
  });

  test("a test notification goes to that phone only", async () => {
    const t = convexTest(schema, modules);
    await t.mutation(api.push.subscribe, PHONE);
    await t.mutation(api.push.sendTest, { endpoint: PHONE.endpoint });
    expect(await queued(t)).toMatchObject([{ kind: "test", endpoint: PHONE.endpoint }]);
  });

  test("the first signing keys are kept", async () => {
    const t = convexTest(schema, modules);
    expect(await t.mutation(internal.push.saveKeys, { publicKey: "a", privateKey: "1" })).toBe("a");
    expect(await t.mutation(internal.push.saveKeys, { publicKey: "b", privateKey: "2" })).toBe("a");
  });

  test("only real push services are accepted", async () => {
    for (const ok of [
      PHONE.endpoint,
      "https://web.push.apple.com/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-pn1p.notify.windows.com/w/?token=abc",
    ]) expect(isPushEndpoint(ok)).toBe(true);
    for (const bad of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com.evil.com/x",
      "https://evilpush.apple.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://127.0.0.1/x",
      "https://evil.com/?fcm.googleapis.com",
      "nonsense",
    ]) expect(isPushEndpoint(bad)).toBe(false);
    const t = convexTest(schema, modules);
    await expect(t.mutation(api.push.subscribe, { ...PHONE, endpoint: "https://evil.com/x" })).rejects.toThrow("isn't supported");
  });
});
