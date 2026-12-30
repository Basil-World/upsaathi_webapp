// Builds the screens for the Android and iPhone apps and copies them into android/ and ios/.
// The website's own build is `npm run build`.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

function run(...args) {
  const { status } = spawnSync(process.execPath, args, { stdio: "inherit", env: { ...process.env, NEXT_PUBLIC_APP: "1" } });
  if (status !== 0) process.exit(status ?? 1);
}

run("node_modules/next/dist/bin/next", "build");
// The iPhone project needs links that Windows refuses, and only builds on a Mac anyway
for (const platform of process.platform === "win32" ? ["android"] : ["android", "ios"]) {
  if (existsSync(platform)) run("node_modules/@capacitor/cli/bin/capacitor", "sync", platform);
}
