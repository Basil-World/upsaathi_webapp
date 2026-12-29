#!/usr/bin/env node
// Live smoke test for cry detection against a real Convex deployment.
//
//   npm run test:cry:live              safe: posts a hidden [STATUS TEST] cry, checks it, resolves it
//   npm run test:cry:live -- --real    posts a REAL cry so you can watch the app alarm, then clear it in the app
//
// Override the deployment with CONVEX_URL / CONVEX_SITE_URL.

const CLOUD = process.env.CONVEX_URL ?? "https://intent-schnauzer-31.convex.cloud";
const SITE = process.env.CONVEX_SITE_URL ?? CLOUD.replace(".convex.cloud", ".convex.site");
const REAL = process.argv.includes("--real");

let failures = 0;
const pass = (msg) => console.log(`  ✔ ${msg}`);
const fail = (msg) => { failures++; console.log(`  ✘ ${msg}`); };
const check = (ok, msg, detail = "") => (ok ? pass(msg) : fail(detail ? `${msg} (${detail})` : msg));

async function convex(kind, path, args = {}) {
  const res = await fetch(`${CLOUD}/api/${kind}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ path, args, format: "json" }),
  });
  const body = await res.json();
  if (body.status !== "success") throw new Error(`${path}: ${body.errorMessage ?? JSON.stringify(body)}`);
  return body.value;
}
const ago = (ms) => `${Math.round((Date.now() - ms) / 1000)}s ago`;

console.log(`Cry detection live test against ${SITE}\n`);

// 1. Backend reachable
const health = await fetch(`${SITE}/api/health`).then((r) => r.json()).catch((e) => ({ error: e.message }));
check(health.ok === true, "backend /api/health responds", JSON.stringify(health));

// With login on, only a family can read its data, so all this script can check is that a cry is accepted
const locked = await convex("query", "account:me").then((me) => me.loginRequired, () => false);

// 2. Teddy status (informational)
const status = locked ? { devices: [] } : await convex("query", "health:getSystemStatus");
const teddy = status.devices.find((d) => d.deviceId === "teddy-esp32");
if (!locked) console.log(
  teddy
    ? `  ℹ teddy last seen ${ago(teddy.lastSeen)}, fw ${teddy.firmware ?? "?"}, RSSI ${teddy.rssi ?? "?"} dBm`
    : "  ℹ teddy-esp32 has never checked in",
);

// 3. Post a cry exactly like the teddy does
const marker = REAL ? "Cry detected" : `[STATUS TEST] cli cry test ${Date.now()}`;
const post = await fetch(`${SITE}/api/cry-detected`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ message: marker, confidence: 0.9 }),
});
const posted = await post.json();
check(post.status === 200 && posted.success === true, `POST /api/cry-detected accepted (${REAL ? "REAL" : "test"} cry)`, JSON.stringify(posted));

if (locked) {
  console.log("  ℹ login is on: sign in to the app to see the result");
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
  process.exit(failures ? 1 : 0);
}

// 4. It reached the database
const latest = (await convex("query", "health:getSystemStatus")).latestAlert;
const stored = REAL ? (await convex("query", "alerts:getAlerts")).find((a) => a._id === posted.id) : latest;
check(stored?._id === posted.id, "alert stored in Convex", `latest=${JSON.stringify(latest)}`);

// 5. What parents see
const visible = await convex("query", "alerts:getAlerts");
const seenByApp = visible.some((a) => a._id === posted.id);
if (REAL) {
  const episode = visible.find((a) => a._id === posted.id);
  check(seenByApp, `visible in the app${posted.merged ? " (merged into the ongoing episode)" : " (new episode)"}`);
  if (episode) console.log(`  ℹ episode: heard ${episode.count ?? 1}x, confidence ${Math.round((episode.confidence ?? 0) * 100)}%`);
  console.log("\n  Now open the app: the 'Cry Detected!' banner / Cry Detection alarm should be showing.");
  console.log("  Tap \"I've checked on the baby\" to clear it.");
} else {
  check(!seenByApp, "test cry is hidden from parents");
  await convex("mutation", "alerts:resolveAlert", { id: posted.id });
  pass("test alert cleaned up");
}

// 6. Recent real detections (informational)
const history = await convex("query", "alerts:getCryHistory");
console.log(`\n  Recent cry episodes (${history.length}):`);
for (const a of history.slice(0, 5)) {
  const last = a.lastDetectedAt ?? a.timestamp;
  console.log(
    `    ${new Date(a.timestamp).toLocaleString()}  heard ${a.count ?? 1}x  last ${ago(last)}  ` +
      `${a.confidence !== undefined ? Math.round(a.confidence * 100) + "%  " : ""}${a.resolved ? "checked" : "OPEN"}`,
  );
}

console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
