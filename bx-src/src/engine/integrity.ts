/** Only return bytes verified against the build. Retry a stale cache once, never clear user storage. */
export async function verifiedResponse(url: string, expected: string, request: typeof fetch, init?: RequestInit): Promise<Response> {
  for (const retry of [false, true]) {
    const response = await request(url, retry ? { ...init, cache: "reload" } : init);
    if (response.ok && !response.redirected) {
      const bytes = await response.arrayBuffer();
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
      if (Array.from(digest, n => n.toString(16).padStart(2, "0")).join("") === expected) {
        return new Response(bytes, { headers: response.headers });
      }
    }
    if (!retry && typeof caches !== "undefined") {
      for (const key of await caches.keys()) {
        if (key.startsWith("bx-engine-") || key.startsWith("bx-shell-")) await (await caches.open(key)).delete(url);
      }
    }
  }
  throw new Error("Engine integrity check failed for " + new URL(url).pathname + ". Reconnect and reload BX.");
}
