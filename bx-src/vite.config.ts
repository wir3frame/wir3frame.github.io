import { defineConfig } from "vitest/config";

// Source lives in bx-src/; the static build lands in ../bx, which GitHub Pages serves at /bx/.
export default defineConfig({
  base: "./",
  build: {
    outDir: "../bx",
    emptyOutDir: true,
    target: "es2023",
  },
  worker: {
    format: "es",
  },
  test: {
    environment: "node",
  },
});
