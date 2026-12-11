// Register BX's service worker (src/sw.ts), which keeps the app and the 18 MB rules engine in the
// browser's cache: a second visit starts without downloading the engine again, and BX plays offline.
// It's registered only after the engine has booted, so on a first visit its copies of the engine's
// files come from the HTTP cache the boot just filled, not a second download.

/** `root` is BX's own folder (where sw.js is): the page's own folder, or its parent for edit/ and debug/. */
export function registerOfflineCache(root = new URL("./", document.baseURI)) {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register(new URL("sw.js", root), { scope: root.pathname, updateViaCache: "none" }).catch((e: unknown) => console.warn("BX: no offline cache:", e));
}
