// The art manifest (PLAN §2.6): every asset BX draws, with its id, category, size and source. The
// gallery at /bx/lab/art.html and the editor's art browser read this list, and a test keeps
// art/manifest.json in step with it.
import { monsterFigure, pcFigure, defaultGear } from "./figures";
import { ADVENTURE_ICONS, adventureIcon } from "./adventure-icons";
import { SCENES, SCENE_IDS, sceneArt } from "./scenes";
import { WALLSETS } from "../view3d/wallset";
import { battleBackdrop, compass, skyAt, titleBanner, townScene } from "./backdrops";
import { SPELL_FX, spellIcon } from "./fx";
import { ITEM_IDS, MAGIC_ART_IDS, itemIcon } from "./items";
import { FAMILIES, monsterIcon, monsterPortrait, monsterSmallpic, monsterSprite, speaks } from "./monsters";
import { NPC_PRESETS, npcPresetPortrait } from "./npcs";
import { svg } from "./paint";
import { CLASS_IDS, type PcLook, pcIcon, pcPortrait } from "./pcs";
import { wallLookSwatch, wallsetSwatch } from "./walls";
import { isoSwatch } from "./iso-swatch";
import { WALL_LOOKS } from "../view3d/wall-looks";

export interface Asset {
  id: string;
  category: string;
  name: string;
  /** Width × height in the asset's own units. */
  size: [number, number];
  author: string;
  source: string;
  /** Draw it, as an <svg> string. */
  render: () => string;
  /** Drawn by a renderer that needs a browser's document (the iso view), so not in Node. */
  browser?: boolean;
}

const AUTHOR = "BX (procedural SVG)";

const title = (id: string) => id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

function monsterAssets(): Asset[] {
  const out: Asset[] = [];
  for (const id of Object.keys(FAMILIES)) {
    const src = `Parametric monster builder (src/art/monsters.ts), family "${id}"`;
    out.push({ id: `monster.${id}.icon`, category: "monster icons", name: title(id), size: [64, 64], author: AUTHOR, source: src, render: () => monsterIcon(id, 64) });
    out.push({
      id: `monster.${id}.sprite`,
      category: "monster sprites",
      name: title(id),
      size: [100, 100],
      author: AUTHOR,
      source: src,
      render: () => svg("0 0 100 100", monsterSprite(id).markup, 120),
    });
    out.push({ id: `monster.${id}.smallpic`, category: "monster smallpics", name: title(id), size: [160, 120], author: AUTHOR, source: src, render: () => monsterSmallpic(id, title(id)) });
    if (speaks(id)) out.push({ id: `monster.${id}.portrait`, category: "monster portraits", name: title(id), size: [96, 96], author: AUTHOR, source: src, render: () => monsterPortrait(id, 96) });
  }
  return out;
}

/** A fixed look per class and sex, for the gallery: the game varies skin, hair and colours. */
function sampleLook(classId: (typeof CLASS_IDS)[number], female: boolean): PcLook {
  return { skin: female ? "#e8b896" : "#c98e6a", hair: female ? "#7a3e1e" : "#3a2a1e", garb: "#4a6aa8", icon: "#ffb35c", style: female ? "long" : "cropped", female, classId };
}

function pcAssets(): Asset[] {
  const out: Asset[] = [];
  for (const c of CLASS_IDS)
    for (const female of [false, true]) {
      const sex = female ? "female" : "male";
      const name = `${title(c)} (${sex})`;
      const src = "Character builder (src/art/pcs.ts)";
      out.push({ id: `pc.${c}.${sex}.portrait`, category: "pc portraits", name, size: [96, 96], author: AUTHOR, source: src, render: () => pcPortrait(sampleLook(c, female), 96, `m-${c}-${sex}`) });
      out.push({ id: `pc.${c}.${sex}.icon`, category: "pc icons", name, size: [48, 48], author: AUTHOR, source: src, render: () => pcIcon(sampleLook(c, female), 48, `mi-${c}-${sex}`) });
    }
  return out;
}

/** A figure as it stands on the battlefield, from the front and from behind, each on its square. */
function figurePair(front: string, back: string): string {
  const tile = `<path d="M0 -16 L32 0 L0 16 L-32 0 Z" fill="#3a3448" stroke="#4d4663"/><ellipse rx="17" ry="8.5" fill="#000" opacity="0.35"/>`;
  return svg("0 0 160 120", `<g transform="translate(42 100)">${tile}${front}</g><g transform="translate(118 100)">${tile}${back}</g>`, 160);
}

function figureAssets(): Asset[] {
  const out: Asset[] = [];
  for (const c of CLASS_IDS)
    for (const female of [false, true]) {
      const sex = female ? "female" : "male";
      const l = sampleLook(c, female);
      const g = defaultGear(c);
      out.push({ id: `figure.pc.${c}.${sex}`, category: "combat figures", name: `${title(c)} (${sex})`, size: [160, 120], author: AUTHOR, source: "Combat figures (src/art/figures.ts), front and back", render: () => figurePair(pcFigure(l, g, { base: 70 }).markup, pcFigure(l, g, { back: true, base: 70 }).markup) });
    }
  for (const id of Object.keys(FAMILIES))
    out.push({ id: `figure.monster.${id}`, category: "combat figures", name: title(id), size: [160, 120], author: AUTHOR, source: `Combat figures (src/art/figures.ts), family "${id}", front and back`, render: () => figurePair(monsterFigure(id, { base: 70 }).markup, monsterFigure(id, { back: true, base: 70 }).markup) });
  return out;
}

function npcAssets(): Asset[] {
  return Object.entries(NPC_PRESETS).map(([id, p]) => ({ id: `npc.${id}`, category: "npc portraits", name: `${p.name} (${p.role})`, size: [96, 96], author: AUTHOR, source: "NPC portraits (src/art/npcs.ts, src/art/pcs.ts)", render: () => npcPresetPortrait(id, 96) }));
}

function itemAssets(): Asset[] {
  return ITEM_IDS.map((id) => ({ id: `item.${id}`, category: "items", name: title(id), size: [48, 48], author: AUTHOR, source: "Item icons (src/art/items.ts)", render: () => itemIcon(id, { size: 48 }) }));
}

function magicAssets(): Asset[] {
  return MAGIC_ART_IDS.map((id) => ({ id: `magic.${id}`, category: "magic items", name: title(id), size: [48, 48], author: AUTHOR, source: "Magic item icons (src/art/items.ts, src/art/emblems.ts)", render: () => itemIcon(id, { size: 48, magic: true }) }));
}

function fxAssets(): Asset[] {
  return Object.keys(SPELL_FX).map((id) => ({ id: `fx.${id}`, category: "spell fx", name: title(id), size: [48, 48], author: AUTHOR, source: "Spell effects (src/art/fx.ts)", render: () => spellIcon(id, 48) }));
}

function sceneAssets(): Asset[] {
  return SCENE_IDS.map((id) => ({ id: `scene.${id}`, category: "scenes", name: SCENES[id]!.name, size: [160, 120], author: AUTHOR, source: "Event scenes (src/art/scenes.ts)", render: () => sceneArt(id) }));
}

function placeAssets(): Asset[] {
  const out: Asset[] = WALLSETS.map((ws) => ({ id: `wallset.${ws.id}`, category: "wallsets", name: ws.name, size: [360, 200], author: AUTHOR, source: "3D view wallsets (src/view3d/wallset.ts, src/view3d/svg-view.ts)", render: () => wallsetSwatch(ws) }));
  for (const ws of WALLSETS)
    out.push({ id: `iso.${ws.id}`, category: "iso ground", name: ws.name, size: [360, 220], author: AUTHOR, source: "Isometric battle ground (src/iso/iso.ts, src/art/iso-swatch.ts): walls, doors shut and open, an exit, rubble, a web, burning oil, stairs, a cache and wall fixtures", render: () => isoSwatch(ws), browser: true });
  for (const ws of WALLSETS)
    for (const look of WALL_LOOKS[ws.id] ?? [])
      out.push({ id: `walllook.${ws.id}.${look.id}`, category: "wall looks", name: `${ws.name}: ${look.name}`, size: [240, 120], author: AUTHOR, source: "Wall looks (src/view3d/wall-looks.ts)", render: () => wallLookSwatch(ws, look) });
  for (const hour of [0, 6, 9, 12, 18, 21]) {
    const sky = skyAt(hour);
    out.push({ id: `backdrop.sky.${hour}`, category: "backdrops", name: `Sky at ${hour}:00`, size: [320, 120], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => svg("0 0 320 120", `<defs><linearGradient id="sk${hour}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.top}"/><stop offset="1" stop-color="${sky.horizon}"/></linearGradient></defs><rect width="320" height="120" rx="12" fill="url(#sk${hour})"/>${sky.orb ? `<circle cx="${sky.orb.u * 320}" cy="${(1 - sky.orb.v) * 100}" r="${sky.orb.r}" fill="${sky.orb.colour}"/>` : ""}`, 320) });
  }
  out.push({ id: "backdrop.town.day", category: "backdrops", name: "Town by day", size: [640, 400], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => svg("0 0 640 400", townScene("Town", 11), 360) });
  out.push({ id: "backdrop.town.night", category: "backdrops", name: "Town by night", size: [640, 400], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => svg("0 0 640 400", townScene("Town", 22), 360) });
  out.push({ id: "backdrop.battle.dungeon", category: "backdrops", name: "Combat: dungeon", size: [640, 400], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => svg("0 0 640 400", battleBackdrop("dungeon", 640, 400), 360, ' style="overflow:hidden"') });
  out.push({ id: "backdrop.battle.wilderness", category: "backdrops", name: "Combat: wilderness", size: [640, 400], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => svg("0 0 640 400", battleBackdrop("wilderness", 640, 400), 360, ' style="overflow:hidden"') });
  out.push({ id: "ui.title-banner", category: "ui", name: "Title banner", size: [720, 260], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => titleBanner("BX") });
  for (const f of ["north", "east", "south", "west"]) out.push({ id: `ui.compass.${f}`, category: "ui", name: `Compass, facing ${f}`, size: [64, 64], author: AUTHOR, source: "Backdrops (src/art/backdrops.ts)", render: () => compass(f, 64) });
  return out;
}

export function assets(): Asset[] {
  return [...pcAssets(), ...npcAssets(), ...monsterAssets(), ...figureAssets(), ...itemAssets(), ...magicAssets(), ...fxAssets(), ...sceneAssets(), ...placeAssets(), ...adventureIconAssets()];
}

/** The pictures an adventure can choose for the title screen. */
function adventureIconAssets(): Asset[] {
  return ADVENTURE_ICONS.map((i) => ({ id: `adventure.${i.id}`, category: "adventure icons", name: i.name, size: [96, 96], author: AUTHOR, source: "Adventure icons (src/art/adventure-icons.ts)", render: () => adventureIcon(i.id, 96) }));
}

/** The manifest as written to art/manifest.json: everything but the drawing. */
export function manifest() {
  return {
    generated_by: "bx-src/src/art/manifest.ts",
    assets: assets().map(({ render: _r, browser: _b, ...a }) => a),
  };
}
