// The pictures a module shows: NPC portraits, event pictures and area art, as SVG strings. The
// game's dialogs and the editor's previews both draw through here, so they look the same.
import { itemIcon } from "../art/items";
import { monsterPortrait, monsterSmallpic, speaks } from "../art/monsters";
import { npcLook } from "../art/npcs";
import { sceneArt } from "../art/scenes";
import { type PcLook, pcPortrait } from "../art/pcs";
import { cleanSvg } from "../art/sanitize";
import { setModuleArt, sizedSvg } from "../art/registry";
import type { Pic, Sidecar } from "../module/sidecar";
import { GARBS, HAIRS, HAIR_COLOURS, ICON_COLOURS, SKINS, lookFor } from "./looks";

/** An imported picture, framed like the other smallpics. */
function framed(markup: string, w: number, h: number): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="12" fill="#1d1a2c" stroke="#4a4368" stroke-width="2"/>${sizedSvg(markup, w - 12, h - 12, 'x="6" y="6"')}</svg>`;
}

export function speakerLook(sidecar: Sidecar | null, npcId: string): PcLook | null {
  const npc = sidecar?.npcs?.[npcId];
  const p = npc?.portrait;
  if (p && "preset" in p) return npcLook(p.preset, { skin: p.skin, hair: p.hair, garb: p.garb });
  if (p && ("monster" in p || ("svg" in p && sidecar?.svgs?.[p.svg]))) return null;
  const portrait = p && !("svg" in p) ? p : undefined;
  const base = lookFor(npc?.name ?? npcId);
  return {
    skin: portrait?.skin ?? SKINS[base.skin]!,
    hair: portrait?.hair ?? HAIR_COLOURS[base.hairColour]!,
    garb: portrait?.garb ?? GARBS[base.garb]!,
    icon: ICON_COLOURS[base.icon]!,
    style: (portrait?.style as PcLook["style"]) ?? HAIRS[base.hair]!,
    female: portrait?.female ?? !!base.female,
    classId: portrait?.class_id ?? "fighter",
  };
}

export function npcPortrait(sidecar: Sidecar | null, npcId: string, size = 96): string {
  const look = speakerLook(sidecar, npcId);
  if (look) return pcPortrait(look, size);
  const portrait = sidecar?.npcs?.[npcId]?.portrait;
  if (portrait && "monster" in portrait) return speaks(portrait.monster) ? monsterPortrait(portrait.monster, size) : monsterSmallpic(portrait.monster, "", size + 24, size + 24);
  return portrait && "svg" in portrait ? framed(sidecar!.svgs![portrait.svg]!, size, size) : "";
}

export function picMarkup(sidecar: Sidecar | null, pic: Pic): string {
  if ("npc" in pic) return npcPortrait(sidecar, pic.npc);
  if ("monster" in pic) return monsterSmallpic(pic.monster, "", 140, 105);
  if ("scene" in pic) return sceneArt(pic.scene, 140, 105);
  if ("svg" in pic) {
    const svg = sidecar?.svgs?.[pic.svg];
    return svg ? framed(svg, 140, 105) : "";
  }
  return itemIcon(pic.item, { size: 72 });
}

/** Area art: "monster:<family>", "item:<id>", "scene:<id>" or "svg:<id>". */
export function areaArtMarkup(sidecar: Sidecar | null, ref: string | undefined): string {
  if (!ref) return "";
  const [kind, ...rest] = ref.split(":");
  const id = rest.join(":");
  if (kind === "monster") return monsterSmallpic(id, "", 150, 112);
  if (kind === "item") return itemIcon(id, { size: 72 });
  if (kind === "scene") return sceneArt(id, 150, 112);
  if (kind === "svg") {
    const svg = sidecar?.svgs?.[id];
    return svg ? framed(svg, 150, 112) : "";
  }
  return "";
}

/**
 * A module opened: clean its pictures again (a .bxmod file could carry anything) and hand its art
 * choices to the drawers. Returns the sidecar with its SVGs cleaned.
 */
export function useModuleArt(sidecar: Sidecar | null): Sidecar | null {
  if (!sidecar) {
    setModuleArt(null);
    return null;
  }
  const svgs: Record<string, string> = {};
  for (const [id, markup] of Object.entries(sidecar.svgs ?? {})) {
    try {
      svgs[id] = cleanSvg(String(markup), `m${id.replace(/[^\w-]/g, "")}-`);
    } catch {
      // A picture that isn't an SVG is left out.
    }
  }
  const clean = { ...sidecar, svgs };
  setModuleArt({ monsters: clean.art?.monsters, items: clean.art?.items, svgs });
  return clean;
}
