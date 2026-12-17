// Run against a fresh production build and a disposable browser profile.
// Neither the published bx/ tree nor the player's browser storage is used.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { build, preview } from "vite";

const outDir = "node_modules/.bx-security-build";
const config = { mode: "production", logLevel: "error", build: { outDir, emptyOutDir: true } };
await build(config);
const server = await preview({ ...config, preview: { host: "127.0.0.1", port: 0, open: false } });
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  const root = server.resolvedUrls.local[0];
  const errors = [];
  page.on("pageerror", err => { console.error(err); errors.push(err.message); });
  page.setDefaultTimeout(30000);

  async function open(path = "") {
    await page.goto(new URL(path, root).href);
    const engine = page.locator("#engine.ok, #engine.bad");
    await engine.waitFor({ timeout: 90000 });
    assert.match(await engine.innerText(), /bxapi/, "rules engine did not start");
    if (path === "edit/") await page.locator("#ed").waitFor();
    if (!path) await page.locator("#adventures:not([aria-busy])").waitFor();
  }

  const upload = (selector, object) => page.setInputFiles(selector, {
    name: "security-test.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(object)),
  });
  const mod = JSON.parse(await readFile(new URL("../src/game/adventures/greyfen.bxmod.json", import.meta.url), "utf8"));
  mod.bx.adventure = mod.adventure.payload.name = "Regression adventure";
  mod.bx.svgs = { crest: '<svg viewBox="0 0 8 8"><circle r="2" onclick="ignored"/></svg>' };

  await open();
  assert.equal(await page.evaluate(() => typeof window.bx), "undefined");
  const policy = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute("content");
  assert.match(policy, /script-src 'self';/);
  assert.match(policy, /object-src 'none'/);
  assert.equal(await page.locator('meta[name="referrer"]').getAttribute("content"), "no-referrer");
  await page.click("#sample-party");
  await page.click("#sample-create");
  await page.click("#begin");
  await page.locator("#play").waitFor();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await open();
  const cached = await page.evaluate(async () => {
    if (!navigator.serviceWorker.controller) throw new Error("Page is not controlled by the service worker");
    const cache = await caches.open((await caches.keys()).find(k => k.startsWith("bx-engine-")));
    const req = (await cache.keys()).find(r => r.url.endsWith("/pyodide.mjs"));
    const original = await (await cache.match(req)).text();
    await cache.put(req, new Response("damaged cache entry"));
    localStorage.setItem("bx.game.samplepicks", "broken");
    return { url: req.url, length: original.length };
  });
  await open();
  assert.equal(await page.evaluate(() => localStorage.getItem("bx.game.samplepicks.recovery")), "broken");
  assert.equal(await page.evaluate(async url => (await (await caches.match(url)).text()).length, cached.url), cached.length);
  await context.setOffline(true);
  await open();
  await context.setOffline(false);
  console.log("Production policy, preference recovery, engine repair and offline startup passed");

  await open("edit/");
  assert.equal(await page.evaluate(() => typeof window.bxEditor), "undefined");
  await upload("#file", mod);
  async function checkArt() {
    await page.locator("#tree").getByText("Art (1)", { exact: true }).click();
    const tile = page.locator("figure.ed-tile.wide").filter({ hasText: "crest" });
    assert.equal(await tile.locator("svg").getAttribute("viewBox"), "0 0 8 8");
    assert.equal(await tile.locator("circle").getAttribute("r"), "2");
    assert.equal(await tile.locator("[onclick]").count(), 0);
  }
  await checkArt();
  await open("edit/");
  await checkArt();
  console.log("Editor SVG preview and project reload passed");

  // Only enable developer mode to create a deterministic checkpoint in this isolated profile.
  page.once("dialog", d => d.accept());
  await page.goto(new URL("debug/", root).href);
  await page.waitForFunction(() => !!window.bx);
  await open();
  await upload("#module-file", mod);
  await page.locator("#module-issues").getByText(/Installed "Regression adventure"/).waitFor();
  const original = await page.evaluate(async () => {
    const { player } = window.bx;
    const adventure_id = localStorage.getItem("bx.game.adventure");
    const character_ids = (await player.call("list_characters", { query: { limit: 100 } })).items.map(c => c.id);
    const session = await player.call("create_session", { body: { adventure_id, character_ids, ruleset: { combat_mode: "tactical" } } });
    const path = { session_id: session.id };
    const view = await player.call("get_player_view", { path });
    await player.call("save_session", { path, body: { label: "Original checkpoint" } });
    return { adventure_id, names: view.party.map(m => m.name) };
  });
  assert.equal(original.names.length, 6);
  mod.bx.svgs.crest = '<svg viewBox="0 0 8 8"><circle r="3"/></svg>';
  page.once("dialog", d => d.dismiss());
  await upload("#module-file", mod);
  await page.locator("#module-issues").getByText(/Replacement cancelled/).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("bx.game.adventure")), original.adventure_id);
  page.once("dialog", d => d.accept());
  await upload("#module-file", mod);
  await page.waitForFunction(id => localStorage.getItem("bx.game.adventure") !== id, original.adventure_id);
  await page.click("#disable-dev");
  await page.waitForFunction(() => !window.bx && document.querySelector("#engine.ok"));
  const saves = page.locator("#saves li");
  const download = page.waitForEvent("download");
  await saves.getByText("Back up", { exact: true }).click();
  const file = await (await download).path();
  const source = await readFile(file, "utf8");
  const backup = JSON.parse(source);
  assert.match(backup.bx.svgs.crest, /r="2"/);
  assert.doesNotMatch(backup.bx.svgs.crest, /onclick/);
  // Give the restored row a distinct label without reserializing 64-bit engine integers.
  const restored = source.replace('"label":"Original checkpoint"', '"label":"Restored checkpoint"');
  assert.notEqual(source, restored);
  await page.setInputFiles("#backup-file", {
    name: "restore.json", mimeType: "application/json", buffer: Buffer.from(restored),
  });
  await page.locator("#backup-status").getByText(/Imported Restored checkpoint/).waitFor();
  await saves.nth(1).waitFor();
  assert.equal(await saves.count(), 2);
  assert.equal(await saves.filter({ hasText: "Original checkpoint" }).count(), 1);
  const copy = saves.filter({ hasText: "Restored checkpoint" });
  const secondDownload = page.waitForEvent("download");
  await copy.getByText("Back up", { exact: true }).click();
  const roundTrip = JSON.parse(await readFile(await (await secondDownload).path(), "utf8"));
  assert.deepEqual(roundTrip.bx, backup.bx);
  await copy.getByText("Load", { exact: true }).click();
  await page.locator("#play").waitFor();
  const roster = await page.locator("#roster").innerText();
  for (const name of original.names) assert.ok(roster.includes(name), "Missing party member " + name);
  assert.deepEqual(errors, []);
  console.log("Replacement consent, original artwork, developer opt-out and save restoration passed");
} finally {
  await browser?.close();
  await server.close();
}
