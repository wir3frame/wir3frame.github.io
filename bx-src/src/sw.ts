// BX's service worker: the app and its rules engine, kept in the browser's cache.
//   - Pages, engine/manifest.json and the other small files that aren't renamed on change are fetched
//     fresh first and fall back to the cache, so a new version shows at once and BX still opens offline.
//   - Built assets (their names carry a hash) and the engine's files (Pyodide's folder carries its
//     version; wheels carry theirs) never change under their names, so they come from the cache first.
// The build (vite.config.ts) replaces BX_FILES below with this build's id, its files and the engine's,
// so each build is a new worker: it installs beside the old one, and on activation deletes old caches.
// The engine's cache is named for the engine, not the build, so a build that keeps the engine keeps it.

interface Files {
  build: string;
  engine: string;
  /** Pages (as their folder, "edit/"), assets and small public files, relative to sw.js. */
  shell: string[];
  /** Fetched fresh first: pages and files whose names don't change. */
  fresh: string[];
  /** The engine's files, relative to sw.js. */
  engineFiles: string[];
}

const FILES = JSON.parse("BX_FILES") as Files;
const sw = self as unknown as ServiceWorkerGlobalScope;
const ROOT = new URL("./", sw.location.href);
const SHELL = `bx-shell-${FILES.build}`;
const ENGINE = `bx-engine-${FILES.engine}`;
const FRESH = new Set(FILES.fresh);
/** How long a page waits for the network before the cached copy is used. */
const PATIENCE = 4000;

/** Put each file in the cache unless it's there already; a file that fails is left for later. */
async function fill(name: string, paths: string[]) {
  const cache = await caches.open(name);
  await Promise.all(
    paths.map(async (p) => {
      const url = new URL(p, ROOT).href;
      if (await cache.match(url)) return;
      try {
        const res = await fetch(url);
        if (res.ok) await cache.put(url, res);
      } catch {
        // offline or gone: the fetch handler fills it when the page asks
      }
    }),
  );
}

sw.addEventListener("install", (e) => {
  e.waitUntil(Promise.all([fill(SHELL, FILES.shell), fill(ENGINE, FILES.engineFiles)]));
});

sw.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("bx-") && k !== SHELL && k !== ENGINE).map((k) => caches.delete(k)))));
});

/** The path under BX's folder, with a folder's index.html as the folder ("edit/index.html" → "edit/"). */
function relative(url: URL): string | null {
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return null;
  return url.pathname.slice(ROOT.pathname.length).replace(/(^|\/)index\.html$/, "$1");
}

async function networkFirst(req: Request, key: string, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  const fromNet = fetch(req).then(async (res) => {
    if (res.ok) await cache.put(key, res.clone());
    return res;
  });
  const timeout = new Promise<undefined>((r) => setTimeout(r, PATIENCE, undefined));
  try {
    const first = await Promise.race([fromNet, timeout]);
    if (first) return first;
    return (await cache.match(key)) ?? (await fromNet);
  } catch (err) {
    const cached = await cache.match(key);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(req: Request, key: string, cacheName: string): Promise<Response> {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(key);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) await cache.put(key, res.clone());
  return res;
}

sw.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const rel = relative(url);
  if (rel === null) return;
  const key = new URL(rel, ROOT).href; // without its query: "?v=2" busts the HTTP cache, not this one
  const engine = rel.startsWith("engine/") && rel !== "engine/manifest.json";
  if (req.cache === "reload" && rel.startsWith("engine/")) {
    e.respondWith(networkFirst(req, key, engine ? ENGINE : SHELL));
    return;
  }
  if (req.mode === "navigate" || FRESH.has(rel)) e.respondWith(networkFirst(req, key, SHELL));
  else e.respondWith(cacheFirst(req, key, engine ? ENGINE : SHELL));
});
