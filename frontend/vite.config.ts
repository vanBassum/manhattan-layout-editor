import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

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
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
  },
})
