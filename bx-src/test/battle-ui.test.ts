import { masonrySection, sectionLayers } from "../src/iso/masonry";
import { afterEach, expect, it, vi } from "vitest";
import { TacticalScreen } from "../src/game/grid";
import type { Game } from "../src/game/store";
import { GREY_STONE, floorLayout, slabLayout, wallLayout } from "../src/view3d/wallset";
import { cutWall } from "../src/iso/iso";

afterEach(() => vi.unstubAllGlobals());

it("selects only available actors without duplicating the roster in the command bar", () => {
  vi.stubGlobal("localStorage", { getItem: () => null });
  vi.stubGlobal("document", { createElement: () => ({ title: "", append() {}, setAttribute() {}, addEventListener() {} }) });
  const tactical = { round_open: true, acting: ["Bram", "Ithil"], order: [] };
  const game = { view: { mode: "tactical", party: [], encounter: { tactical } }, names: new Map() } as unknown as Game;
  const host = {} as HTMLElement;
  const screen = new TacticalScreen(game, host, vi.fn(), () => ({ wallset: GREY_STONE, lit: true }), host, host);
  vi.spyOn(screen, "draw").mockImplementation(() => {});
  screen.select("Bram");
  expect(screen.actor).toBe("Bram");
  screen.select("Ithil");
  screen.select("spent");
  expect(screen.actor).toBe("Ithil");
  expect(screen.menuItems()[0]?.title).toMatch(/^Walk/);
  tactical.round_open = false;
  expect(screen.canSelect("Bram")).toBe(false);
});

it("crops a wall from its base with the original vertical scale", () => {
  const face = '<use href="#wall"/>';
  expect(cutWall(face, 46, "grey")).toBe(face);
  for (const height of [9, 24]) {
    const svg = cutWall(face, height, "grey");
    const [, y, , h] = svg
      .match(/viewBox="([^"]+)"/)![1]!
      .split(" ")
      .map(Number);
    expect(y! + h!).toBeCloseTo(1);
    expect(height / h!).toBeCloseTo(46);
    expect(svg).toContain(face);
  }
});

it("lays square flags on grid boundaries and preserves large floor features", () => {
  for (let seed = 0; seed < 40; seed++) {
    for (const tile of floorLayout("stone", seed, slabLayout)) {
      expect(tile.u1 - tile.u0).toBeCloseTo(0.46);
      expect(tile.v1 - tile.v0).toBeCloseTo(0.46);
    }
    for (const style of ["crypt", "lava", "ice", "sewer"] as const) {
      const features = (blocks: ReturnType<typeof floorLayout>) => blocks.filter((b) => b.mat || b.u1 - b.u0 > 0.7);
      expect(features(floorLayout(style, seed, slabLayout))).toEqual(features(floorLayout(style, seed)));
    }
  }
});

it("keeps course heights across five-foot edges without repeating their joints", () => {
  for (const style of ["stone", "brick", "castle", "crypt", "temple", "sewer"] as const) {
    const a = masonrySection(style, 301);
    const b = masonrySection(style, 752);
    expect(a.map((s) => [s.v0, s.v1])).toEqual(b.map((s) => [s.v0, s.v1]));
    expect(a.map((s) => s.u1)).not.toEqual(b.map((s) => s.u1));
    expect(a.every((s) => s.u0 >= 0 && s.u1 <= 1 && s.u1 - s.u0 > 0.1)).toBe(true);
    const original = wallLayout(style, 4);
    const sections = sectionLayers(style, 301, original);
    expect(sections.base).toEqual(a);
    expect(sections.details).toEqual(original.filter((s) => !s.masonry));
  }
});
