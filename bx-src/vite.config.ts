import { defineConfig } from "vitest/config";
import { serviceWorker, engineHashes, browserPolicy } from "./tools/sw-plugin.mjs";

// Source lives in bx-src/; the static build lands in ../bx, which GitHub Pages serves at /bx/.
export default defineConfig({
  base: "./",
  plugins: [serviceWorker(), browserPolicy()],
  define: { __ENGINE_HASHES__: JSON.stringify(engineHashes()) },
  build: {
    outDir: "../bx",
    emptyOutDir: true,
    target: "es2023",
    rollupOptions: {
      // Paths are relative to bx-src/, where the build runs.
      input: { main: "index.html", edit: "edit/index.html", debug: "debug/index.html", view3d: "lab/view3d.html", art: "lab/art.html", iso: "lab/iso.html", sw: "src/sw.ts" },
      // The service worker keeps one name, at BX's root, so its scope is all of BX.
      output: { entryFileNames: (chunk) => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js") },
    },
  },
  worker: {
    format: "es",
  },
  test: {
    environment: "node",
  },
});
