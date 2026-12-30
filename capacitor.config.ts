import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.upsaathi.app", // can't change once the app is in a store
  appName: "Upsaathi",
  webDir: "out", // made by `npm run app:build`
};

export default config;
