import { places } from "../src/art/expedition-towns";
import { townScene } from "../src/art/backdrops";
import { expect, it } from "vitest";
import { hosts, townVisit } from "../src/art/town-scenes";
import { speakerLook } from "../src/game/pictures";
import { DialogUI } from "../src/game/events";
import type { Sidecar } from "../src/module/sidecar";

const adventures = import.meta.glob<{ bx: Sidecar }>(
  "../src/game/adventures/*.bxmod.json",
  { eager: true },
);

it("draws the seven services and all bundled town conversations with local SVG paints", () => {
  const scenes = Object.keys(hosts).map((place) =>
    townVisit(place, null, 12, []),
  );
  expect(scenes).toHaveLength(7);
  for (const { bx } of Object.values(adventures)) {
    for (const { trigger, id } of bx.events ?? []) {
      if (trigger.on !== "action" || trigger.where !== "town") continue;
      expect(bx.npcs?.[id], id).toBeDefined();
      const guest = speakerLook(bx, id);
      expect(guest, id).toBeTruthy();
      scenes.push(townVisit(id, guest, 12, []));
    }
  }
  expect(scenes).toHaveLength(29);
  for (const town of places) {
    scenes.push(townScene(town, 12), townScene(town, 22));
    for (const service of Object.keys(hosts))
      scenes.push(townVisit(service, null, 12, [], town));
  }
  const all = new Set<string>();
  for (const scene of scenes) {
    expect(scene).toContain('viewBox="0 0 640 400"');
    expect(scene).not.toMatch(/NaN|undefined|<image|<foreignObject/);
    const ids = [...scene.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    for (const id of ids) {
      expect(all.has(id), id).toBe(false);
      all.add(id);
    }
    for (const [, ref] of scene.matchAll(/url\(#([^)]+)\)/g))
      expect(ids).toContain(ref);
  }
});

it("lights only restored Wardring sockets", () => {
  const svg = townVisit("elspeth", null, 22, [
    true,
    false,
    false,
    true,
    false,
    true,
  ]);
  expect(svg.match(/opacity=".22"/g)).toHaveLength(3);
});

it("follows the current speaker and leaves other illustrations alone", () => {
  const ui = new DialogUI(() => {});
  void ui.page({ pic: { npc: "nell" }, text: "Hello", buttons: ["Continue"] });
  expect(ui.speakerId).toBe("nell");
  void ui.page({
    pic: { item: "torch" },
    text: "A torch",
    buttons: ["Continue"],
  });
  expect(ui.speakerId).toBeNull();
});
