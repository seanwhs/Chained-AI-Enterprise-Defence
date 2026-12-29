import fs from "node:fs";
import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// GitHub Pages support: base path controlled through VITE_BASE (defaults to "/").
const base = process.env.VITE_BASE ?? "/";

/** Copy index.html to 404.html after build for SPA routing fallback on GitHub Pages. */
function spaFallback(): Plugin {
  return {
    name: "spa-404-fallback",
    closeBundle() {
      const dist = new URL("./dist", import.meta.url).pathname;
      try {
        fs.copyFileSync(`${dist}/index.html`, `${dist}/404.html`);
        console.log("Copied dist/index.html -> dist/404.html (SPA routing fallback)");
      } catch (err) {
        console.warn("SPA fallback copy failed", err);
      }
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), tailwindcss(), spaFallback()],
  build: {
    chunkSizeWarningLimit: 1600,
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
  },
});
