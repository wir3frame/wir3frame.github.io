// The Vite plugin that fills in BX's service worker (src/sw.ts). Plain JS, so vite.config.ts needs no Node types.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const PUBLIC = join(import.meta.dirname, "..", "public");

/** Every file under a folder, relative to it, with "/" between parts. */
function walk(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === ".DS_Store") return [];
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p, base) : [relative(base, p).split("\\").join("/")];
  });
}

/**
 * Fill in the service worker (src/sw.ts, built as sw.js) with this build's files: the pages and
 * assets Vite wrote, the small public files, and the engine's files from public/engine/manifest.json.
 * The build id is a hash of all their names, so every build that changes a file is a new worker.
 */
export function serviceWorker() {
  return {
    name: "bx-service-worker",
    apply: "build",
    enforce: "post",
    generateBundle(_options, bundle) {
      const chunk = bundle["sw.js"];
      if (!chunk || chunk.type !== "chunk") throw new Error("bx-service-worker: sw.js wasn't built");
      const manifest = JSON.parse(readFileSync(join(PUBLIC, "engine", "manifest.json"), "utf8"));
      const engineFiles = [...Object.keys(manifest.sizes), `${manifest.pyodideDir}/pyodide.mjs`, `${manifest.pyodideDir}/pyodide.asm.mjs`].map((f) => `engine/${f}`).sort();
      const built = Object.keys(bundle).filter((f) => f !== "sw.js" && !f.endsWith(".map"));
      const pages = built.filter((f) => f.endsWith(".html")).map((f) => f.replace(/(^|\/)index\.html$/, "$1"));
      const small = walk(PUBLIC).filter((f) => !f.startsWith("engine/"));
      const fresh = [...pages, ...small, "engine/manifest.json"].sort();
      const shell = [...new Set([...fresh, ...built.filter((f) => !f.endsWith(".html"))])].sort();
      const engine = createHash("sha256").update(JSON.stringify(engineHashes())).digest("hex").slice(0, 12);
      const build = createHash("sha256")
        .update(JSON.stringify([shell, engine]))
        .digest("hex")
        .slice(0, 12);
      const files = JSON.stringify({ build, engine, shell, fresh, engineFiles });
      const code = chunk.code.replace(/(["'`])BX_FILES\1/, () => JSON.stringify(files));
      if (code === chunk.code) throw new Error("bx-service-worker: BX_FILES not found in sw.js");
      chunk.code = code;
    },
  };
}

// Pin the exact local engine distribution in the compiled worker. Never rely on
// a downloaded manifest to authenticate its own contents.
export function engineHashes() {
  const dir = join(PUBLIC, "engine");
  return Object.fromEntries(walk(dir).map(path => [
    path, createHash("sha256").update(readFileSync(join(dir, path))).digest("hex"),
  ]));
}

export function browserPolicy() {
  const policy = [
    "default-src 'none'", "base-uri 'none'", "object-src 'none'", "form-action 'none'",
    "script-src 'self'", "worker-src 'self'", "connect-src 'self'", "img-src 'self' data: blob:",
    "font-src 'self' data:", "style-src 'self' 'unsafe-inline'", "media-src 'self' blob:",
  ].join("; ");
  return {
    name: "bx-page-policy", apply: "build",
    transformIndexHtml() {
      return [
        { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" },
        { tag: "meta", attrs: { name: "referrer", content: "no-referrer" }, injectTo: "head-prepend" },
      ];
    },
  };
}
