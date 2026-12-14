import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Préfixe des URL : « / » en local et dans l'image nginx ; « /simu-budget/ » pour GitHub Pages (BASE_PATH, voir .github/workflows/pages.yml).
  base: process.env.BASE_PATH ?? "/",
  server: { port: 5173, host: "0.0.0.0" },
  build: { chunkSizeWarningLimit: 1500 },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    pool: "threads",
    setupFiles: ["tests/setup-precalc.ts"],
  },
});
