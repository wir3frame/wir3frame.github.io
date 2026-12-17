import type { Plugin } from "vite";
/** Fill in the service worker (src/sw.ts, built as sw.js) with this build's files. */
export function serviceWorker(): Plugin;
export function browserPolicy(): Plugin;
export function engineHashes(): Record<string, string>;
