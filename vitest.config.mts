import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Backend tests run Convex functions against convex-test's in-memory backend.
// The tests in src/ cover plain calculations, not the screens.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: {
    environment: "edge-runtime",
    include: ["convex/**/*.test.ts", "src/**/*.test.ts"],
    server: { deps: { inline: ["convex-test"] } },
  },
});
