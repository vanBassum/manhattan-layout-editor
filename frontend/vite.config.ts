import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

/** They calculate, but with what only a browser has. */
const needPage = ["src/chart/export.test.ts", "src/drafts/DraftStore.test.ts"]

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5178,
    strictPort: true,
    // The viewer and the API share one origin, as they do in the image. An AI assistant finds out how to connect at
    // the second address.
    proxy: {
      "/api": "http://localhost:5310",
      "/.well-known": "http://localhost:5310",
    },
  },
  resolve: {
    alias: { "@": resolve(import.meta.dirname, "./src") },
  },
  test: {
    // Half of the processors of a computer are no real ones, and with more workers everything waits for each other.
    maxWorkers: process.env.CI ? undefined : "65%",
    projects: [
      {
        extends: true,
        test: {
          name: "page",
          include: ["src/**/*.test.tsx", ...needPage],
          environment: "jsdom",
          setupFiles: "./src/test/setup.ts",
        },
      },
      // What only calculates needs no page, and starts sooner without one.
      {
        extends: true,
        test: {
          name: "logic",
          include: ["src/**/*.test.ts"],
          exclude: needPage,
        },
      },
    ],
  },
})
