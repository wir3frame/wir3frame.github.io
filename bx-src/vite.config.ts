import { defineConfig } from "vitest/config";

// Source lives in bx-src/; the static build lands in ../bx, which GitHub Pages serves at /bx/.
export default defineConfig({
  base: "./",
  build: {
    outDir: "../bx",
    emptyOutDir: true,
    target: "es2023",
    rollupOptions: {
      // Paths are relative to bx-src/, where the build runs.
      input: { main: "index.html", edit: "edit/index.html", debug: "debug/index.html", view3d: "lab/view3d.html", art: "lab/art.html", iso: "lab/iso.html" },
    },
  },
  worker: {
    format: "es",
  },
  test: {
    environment: "node",
  },
});
