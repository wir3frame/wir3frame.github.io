import { carryEdition, edition } from "../module/revisions";
// The UA-style play screen: viewport, party roster, text window and menu bar. Every action is a
// bxapi command sent through the Game store; buttons the rules would refuse are greyed out with
// osrlib's reason where the view supplies one.
import { hosts, townVisit, type VisitScene } from "../art/town-scenes";
import { compass } from "../art/backdrops";
import { itemIcon } from "../art/items";
import { monsterSmallpic } from "../art/monsters";
import type { AnyCommand, Direction, MemberView, PlayerView } from "../engine/api";
import type { Dir } from "../view3d/map";
import { turned } from "../view3d/camera";
import { areaMap } from "./areamap";
import { type BattleSummary, summarize, summaryPanel } from "./after-battle";
import { tacticalOf } from "./tactical";
import { TacticalScreen } from "./grid";
import { lookFor, portraitSvg, svgEl } from "./looks";
import { ShopFeedback } from "./shop-feedback";
import { prepareForm } from "./preparation";
import { characterSheet } from "./sheet";
import { type MagicWare, type ShopSpell, loadShopSpells, loadWares, magicShopSheet } from "./magic-shop";
import { dangerOf, heardFlag, hiringIn, openServices, rumoursNow, sells, serviceName, type ServiceId, settlementOf } from "../module/settlement";
import { settlementScene } from "../art/settlement";
import { type CatalogItem, hallSheet, innSheet, loadCatalog, overloaded, partySheet, sellSheet, shopSheet, tavernSheet, templeSheet } from "./town";
import { calling, characters, hirelings, isHireling, MAX_CHARACTERS } from "./company";
import { type Homecoming, homecoming, homecomingPanel, makeUpXp } from "./homecoming";
import { board, bury, employer, hire, inLine, mostHired, type Offer, owed, settle, termsText, unsettled } from "./hiring";
import { $, act, h } from "./dom";
import { adventureOf, currentLevel, doorLook, doorRef, here, levelFromView, sideOf, usableHere, withSetPieces } from "./map";
import { roomShell } from "../iso/room";
import { type LevelSetPieces, levelSetPieces, placeSetPiece, LARGE_PROPS } from "../module/setpiece-place";
import type { Condition, Sidecar } from "../module/sidecar";
import type { AdventureDocument, LevelSpec } from "../engine/bxapi";
import { switchFlag } from "../view3d/wall-looks";
import type { Change, Game } from "./store";
import { Viewport, lightKind } from "./viewport";
import { wallsetForLevel } from "../view3d/wallset";
import { FieldView } from "./field-view";
import { Sea } from "./sailing";
import { meetingPanel } from "./meeting";
import { TravelScreen, hungry } from "./travel";
import { DIR_WORD, firstReason, money, timeOfDay } from "./words";
import { sidecarFor } from "../module/bxmod";
import { EventRuntime, holds, placeOf as standing } from "../module/runtime";
import { DialogUI } from "./events";
import { SetPieces, placeOf } from "./setpieces";
import { groundOf } from "../iso/outdoors";
import { FloorItems, floorItemsOn } from "./floor-items";
import { areaArtMarkup, useModuleArt, speakerLook, npcPortrait } from "./pictures";

type Menu = "move" | "area" | "cast" | "view" | "encamp" | "search" | "look" | "party" | "journal" | "shop" | "smith" | "magic" | "temple" | "sell" | "tavern" | "inn" | "hiring" | "harbour";
/** Town services: opened from the town scene, not the menu bar. */
const SERVICES = Object.keys(hosts) as Menu[];
/** A round is ten seconds: 8,640 to the day. */
const ROUNDS_A_WEEK = 7 * 8640;
const DIRS: Dir[] = ["north", "east", "south", "west"];
const COMPASS: Record<string, string> = { north: "N", east: "E", south: "S", west: "W" };

export class PlayScreen {
  private viewport: Viewport;
  private townAction: string | null = null;
  /** The part of a city the party is in, and what its magic shop has on the shelf. */
  private district: string | null = null;
  private wares: MagicWare[] | null = null;
  private menu: Menu | null = null;
  private shopFeedback = new ShopFeedback();
  private selected: string | null = null;
  private shown = 0;
  private dungeonNames = new Map<string, string>();
  private adventureDungeons: { id: string; name: string }[] = [];
  /** Each level's set pieces, by "dungeon:level": their things, and the cells they close (module/setpiece-place.ts). */
  private foeText = new Map<string, string>();
  private setPieceLevels = new Map<string, { pieces: LevelSetPieces; level: LevelSpec }>();
  private catalog: CatalogItem[] | null = null;
  private shopSpells: ShopSpell[] | null = null;
  /** What the last adventure came to, shown over the town until the player goes on. */
  private home: Homecoming | null = null;
  /** The Hiring Hall's notices, read afresh on each visit and after each hiring. */
  private offers: Offer[] | null = null;
  /** The battle screen: every fight is on the grid. */
  private grid: TacticalScreen;
  /** What the last battle came to, shown once its blows have played out, until the player goes on. */
  private after: BattleSummary | null = null;
  /** The hex map, for an adventure that has one. */
  private road: TravelScreen;
  /** The country between the party and whoever it met in the open. */
  private field: FieldView;
  private setPieces: SetPieces;
  private sea: Sea;
  private floor: FloorItems;
  /** The session whose module has been read. */
  private learnt: string | null = null;
  /** The module's events, when its adventure has a sidecar with any. */
  private events: EventRuntime | null = null;
  private dialog = new DialogUI(() => this.render(null));

  constructor(
    private game: Game,
    private onQuit: () => void,
    private onJourney: (id: string) => void,
  ) {
    this.viewport = new Viewport($("viewport"));
    this.setPieces = new SetPieces(
      game,
      () => this.dialog.sidecar ?? null,
      () => this.learnt === this.game.session?.id,
      (seed) => this.sea.deck(seed),
    );
    const settled = async () => {
      while (this.events?.busy && !this.dialog.open) await new Promise((r) => setTimeout(r, 15));
    };
    this.sea = new Sea(game, {
      holds: (when) => this.flagsHold(when),
      talking: () => this.dialog.open,
      settled,
      ready: async () => {
        this.home = null;
        if (this.view.mode === "town" && unsettled(this.view)) await this.payHirelings();
      },
      goHome: () => this.goHome("enter_town"),
      redraw: () => this.render(null),
    });
    this.floor = new FloorItems(game);
    this.grid = new TacticalScreen(game, $("grid"), () => this.render(null), () => {
      // The battle's ground: the level's wallset, and whether it's lit (else the party's torches light it).
      const v = this.game.view;
      const h0 = v ? here(v) : null;
      const ex = v ? currentLevel(v) : null;
      // Out on the map there is no level: the sky lights the fight, or fails to.
      const outdoors = v?.location.kind === "wilderness";
      const light = ex?.light ?? (outdoors && v.daytime !== false ? "open_sky" : "dark");
      // What the party knows lies on the level: stairs and the like, caches not yet emptied, and the
      // module's fixtures on the walls (a switch drawn by its flag).
      const features = [
        ...(ex?.transitions ?? []).map((t) => ({ kind: t.kind as string, cell: t.position })),
        ...(ex?.features ?? []).filter((f) => f.cell && !f.emptied && (f.kind === "treasure_cache" || f.kind === "generated_cache")).map((f) => ({ kind: "cache", cell: f.cell! })),
      ];
      // A supplied battlefield uses local 5-foot squares. Map its dressing back to the room.
      const wallset = wallsetForLevel(light, h0?.level ?? 1, h0 ? this.wallsetOf(h0.dungeon, h0.level) : undefined);
      // Items dropped in the battle (emulated, when the player turned it on), and a set piece's props.
      const dropped = floorItemsOn() ? this.floor.props() : [];
      const setPiece = this.setPieces.active;
      const dressing = h0 ? this.dialog.sidecar?.levels?.[`${h0.dungeon}:${h0.level}`] : undefined;
      const fixtures = Object.entries(dressing?.fixtures ?? {}).flatMap(([side, id]) => {
        const m = /^(\d+),(\d+):(north|east|south|west)$/.exec(side);
        return m && h0 ? [{ cell: [Number(m[1]), Number(m[2])] as [number, number], side: m[3] as "north", id, on: this.events?.flag(switchFlag(h0.dungeon, h0.level, side)) === true }] : [];
      });
      if (outdoors) {
        // The country the party believes it's in, with what the field put on it.
        const terrain = setPiece?.ground ?? placeOf(v, this.dialog.sidecar?.world).terrain;
        return { wallset: groundOf(terrain, light !== "dark"), lit: light !== "dark", props: [...(setPiece?.piece.props ?? []), ...dropped] };
      }
      const seed = h0 ? `${h0.dungeon}:${h0.level}` : "";
      const dress = { seed, walls: dressing?.walls, doors: dressing?.doors };
      const level = this.setPieceLevels.get(seed);
      if (setPiece) {
        const shell = roomShell(setPiece.piece);
        const offset: [number, number] = [0, 0];
        const room = level?.level.areas.find(a => `${seed}:${a.id}` === setPiece.ref);
        const sp = this.dialog.sidecar?.set_pieces?.[setPiece.ref];
        const mapped = room && sp && placeSetPiece(sp, room.cells, offset);
        const cells = new Set(mapped ? room!.cells.map(String) : []);
        const local = <T extends {cell: readonly [number,number]}>(list: T[]) =>
          list.filter(f => cells.has(String(f.cell))).map(f => ({...f, cell: [f.cell[0]-offset[0]/2, f.cell[1]-offset[1]/2] as [number,number]}));
        return { wallset, lit: light !== "dark", shell, dress: {...dress, offset}, features: local(features),
          fixtures: local(fixtures), props: [...setPiece.piece.props.map(p => ({ ...p, room: setPiece.ref })), ...dropped] };
      }
      // Wandering encounters use level coordinates. Never reveal props beyond
      // the squares supplied by the engine, or put a blocker on walkable ground.
      const tactical = tacticalOf(v);
      const seen = new Set(tactical?.seen?.map(String));
      const blocked = new Set(tactical?.blocked.map(String));
      const props = level?.pieces.props.filter(p => LARGE_PROPS.has(p.kind)
        ? blocked.has(String(p.square)) : seen.has(String(p.square))) ?? [];
      return { wallset, lit: light !== "dark", dress, features, fixtures, props: [...props, ...dropped] };
    }, $("battle-side"), $("decl-side"));
    this.grid.floor = this.floor;
    this.road = new TravelScreen(game, $("hexmap"), {
      dress: () => this.dialog.sidecar?.world,
      lands: () => this.lands(),
      talking: () => this.dialog.open,
      settled,
      sea: this.sea,
      goHome: () => this.goHome("enter_town"),
      enter: (dungeon_id) => this.setOut({ command_type: "enter_dungeon", dungeon_id } as AnyCommand),
      redraw: () => this.render(null),
    });
    this.field = new FieldView(game, $("field"), () => this.render(null), () => this.sea.foe);
    game.onChange((c) => this.update(c));
    document.addEventListener("keydown", (e) => this.key(e));
  }

  /**
   * The town's ways out: a button for each dungeon. A module whose sidecar lists its dungeons as a quest
   * in turn (Sidecar.dungeons) gets a track instead: each dungeon done, open, or sealed with its reason.
   */
  private dungeonList(dungeons: { id: string; name: string }[], goWhy: string | null): HTMLElement {
    const send = (dungeon_id: string) => () => void this.setOut({ command_type: "enter_dungeon", dungeon_id } as AnyCommand);
    const gates = this.dialog.sidecar?.dungeons;
    if (!gates || !Object.keys(gates).length) return h("div", { class: "actions" }, ...dungeons.map((d) => act(`Go to ${d.name}`, goWhy, send(d.id), "")));
    const flags = (c: Condition[] | undefined) => holds(c, Object.fromEntries((c ?? []).map((x) => [x.flag, this.events?.flag(x.flag)]).filter(([, v]) => v !== undefined)));
    const rows = dungeons.map((d) => {
      const g = gates[d.id];
      const open = !g || flags(g.opens_when);
      const done = !!g?.done_when && flags(g.done_when);
      const state = done ? "done" : open ? "open" : "sealed";
      const mark = h("span", { class: "quest-mark", "aria-hidden": "true", textContent: done ? "\u2713" : open ? "\u25B6" : "\u{1F512}" });
      const label = h("span", { class: "quest-label", textContent: g?.label ?? "" });
      const go = open ? act(done ? `Return to ${d.name}` : `Go to ${d.name}`, goWhy, send(d.id), done ? "" : "primary") : h("span", { class: "quest-name", textContent: d.name });
      const why = !open && g?.sealed ? h("span", { class: "quest-why", textContent: g.sealed }) : "";
      return h("li", { class: `quest-step ${state}`, "aria-label": `${g?.label ? `${g.label}: ` : ""}${d.name}, ${state}` }, mark, label, go, why);
    });
    const done = dungeons.filter((d) => gates[d.id]?.done_when && flags(gates[d.id]!.done_when)).length;
    const listed = dungeons.filter((d) => gates[d.id]).length;
    return h("section", { class: "quest-track" }, h("h3", { textContent: `The quest: ${done} of ${listed} done` }), h("ol", {}, ...rows));
  }

  /** Called when a session opens: learn the adventure's dungeons for the town screen. */
  async opened() {
    const stood = standing(this.view);
    this.townAction = null;
    this.district = null;
    this.after = null;
    this.home = null;
    this.shopFeedback.reset();
    this.road.reset();
    this.field.reset();
    this.dungeonNames.clear();
    this.adventureDungeons = [];
    const id = await this.adventureId();
    if (id) {
      try {
        const adv = await this.game.api.call("get_adventure", { path: { adventure_id: id } });
        this.adventureDungeons = adv.dungeons.map((d) => ({ id: d.id, name: d.name }));
      } catch {
        // Without it, the town lists the dungeons the party has entered.
      }
    }
    this.menu = null;
    this.shown = 0;
    $("text").replaceChildren();
    // The module's pictures are cleaned again here, and its art choices go to the drawers.
    const session = this.game.session!;
    const bx = useModuleArt(await edition(session.adventure_id ?? session.id, () => sidecarFor(session.adventure_name)));
    await this.learnSetPieces(bx);
    await this.learnFoes(bx);
    this.dialog.sidecar = bx;
    await this.learnSea(bx);
    // A game opened mid-battle waits for this: its ground may be one the module drew.
    this.learnt = session.id;
    void this.setPieces.update().then((changed) => changed && this.render(null));
    this.events = bx?.events?.length || bx?.start_text
      ? new EventRuntime(
          {
            api: this.game.api,
            sessionId: () => this.game.session!.id,
            view: () => this.game.view!,
            referee: (cmd) => this.game.referee(cmd),
            battlefield: (field) => this.setPieces.call(field),
            seaHex: () => (this.sea.aboard ? this.sea.voyage!.state.at : null),
            say: (text, kind) => {
              this.game.say(text, kind);
              this.drawText();
            },
          },
          bx,
          this.dialog,
        )
      : null;
    this.render(null);
    if (this.events) await this.events.opened(stood).catch((e: unknown) => this.game.say(`The module's events didn't start: ${e instanceof Error ? e.message : String(e)}`, "bad"));
    this.render(null);
  }

  /** The sidecar's wallset for a level, if it names one. */
  private wallsetOf(dungeon: string, level: number) {
    return this.dialog.sidecar?.levels?.[`${dungeon}:${level}`]?.wallset;
  }

  /** What BX adds to the town the party is in. */
  private get settlement() {
    return this.view.mode === "town" ? settlementOf(this.dialog.sidecar, this.view.location.town_id) : null;
  }

  private goDistrict(id: string | null) {
    this.district = id;
    // A counter in another district isn't in front of the party any more.
    if (this.menu && SERVICES.includes(this.menu)) this.menu = null;
    this.render(null);
  }

  /** The characters' average level, without the fallen. */
  private level() {
    const levels = characters(this.view).filter((m) => m.current_hp > 0).map((m) => m.level);
    return levels.length ? levels.reduce((a, b) => a + b, 0) / levels.length : 1;
  }

  /** The lands the party has heard of, each with a word for its danger to characters of their level. */
  private lands() {
    const known = Object.entries(this.dialog.sidecar?.world?.lands ?? {}).filter(([id]) => this.events?.flag(heardFlag(id)) === true);
    const now = this.level();
    return known.map(([, x]) => ({ name: x.name, at: x.at, danger: dangerOf(x.levels[1], now) }));
  }

  private flagsHold(c: Condition[] | undefined): boolean {
    return holds(c, Object.fromEntries((c ?? []).map((x) => [x.flag, this.events?.flag(x.flag)]).filter(([, v]) => v !== undefined)));
  }

  /** What the tables here are saying, this week of the game. */
  private rumours() {
    const v = this.view;
    const flags = (c: Condition[] | undefined) => holds(c, Object.fromEntries((c ?? []).map((x) => [x.flag, this.events?.flag(x.flag)]).filter(([, y]) => y !== undefined)));
    const said = rumoursNow(this.dialog.sidecar, this.settlement, flags, `${this.game.session?.id}:${v.location.town_id ?? ""}`, Math.floor(v.clock_rounds / ROUNDS_A_WEEK));
    // A land the map can name has the same word for its danger here as there: to these characters, now.
    const lands = this.dialog.sidecar?.world?.lands ?? {};
    return said.map((r) => (r.zone && lands[r.zone] ? { ...r, danger: dangerOf(lands[r.zone]!.levels[1], this.level()) } : r));
  }

  private get view(): PlayerView {
    return this.game.view!;
  }

  private get member(): MemberView | null {
    const party = this.view.party;
    return party.find((m) => m.id === this.selected) ?? party.find((m) => m.current_hp > 0) ?? party[0] ?? null;
  }

  private noticeTimer?: number;

  private showNotice(lines?: string[]) {
    const panel = $("inventory-notice");
    window.clearTimeout(this.noticeTimer);
    panel.hidden = !lines?.length;
    if (!lines?.length) return;
    panel.querySelector("[role=status]")!.textContent = lines.join("\n");
    panel.scrollTop = 0;
    panel.querySelector("button")!.onclick = () => this.showNotice();
    this.noticeTimer = window.setTimeout(() => this.showNotice(), Math.max(7000, lines.length * 2000));
  }

  private update(c: Change) {
    if (!this.game.view) return;
    const summary = summarize((c.outcome?.events ?? []) as Parameters<typeof summarize>[0]);
    if (summary) this.after = summary;
    if (["tactical", "encounter", "battle"].includes(this.game.view.mode)) this.after = null;
    this.road.update(c);
    this.field.update(c);
    if (c.notice || !c.cmd || c.viewBefore?.mode !== this.view.mode || c.cmd.command_type === "move_party") this.showNotice(c.notice);
    this.grid.update(c);
    this.render(c);
    // A keyed encounter with a hand-made battlefield: send it, then draw the battle on it.
    if (this.sea.aboard) void this.sea.voyage!.settle().then(() => this.render(null));
    void this.setPieces.update().then((changed) => changed && this.render(null));
    // Items on the floor (emulated): a thrown weapon lands, and a won battle's leavings are gathered.
    if (floorItemsOn()) void this.floor.afterChange(c).then(() => this.render(null));
    // A command the player sent may trigger the module's events; their own referee commands don't re-enter.
    if (this.events && c.cmd && !this.events.busy) void this.events.afterChange().then(() => this.render(null));
  }

  // Drawing -------------------------------------------------------------------------------------

  private render(c: Change | null) {
    const v = this.view;
    for (const d of v.dungeons) this.dungeonNames.set(d.id, d.name);
    for (const d of this.adventureDungeons) this.dungeonNames.set(d.id, d.name);

    this.drawViewport(c);
    this.road.draw();
    this.field.draw();
    if (this.field.busy) $("hexmap").hidden = true;
    this.drawRoster();
    this.drawStatus();
    this.drawText();
    this.drawScene();
    if (this.menu && !this.menusFor().includes(this.menu)) this.menu = null;
    this.grid.draw();
    this.drawMenubar();
    this.drawSheet();
  }

  /**
   * The installed adventure this game plays: the one it was begun with, or, when that's gone (a restored
   * game, or a bundled adventure a newer copy has replaced), the one of the same name.
   */
  private async adventureId(): Promise<string | null> {
    try {
      const { items } = await this.game.api.call("list_adventures", { query: { limit: 200 } });
      return adventureOf(items, this.game.session?.adventure_id, this.game.view?.adventure_name);
    } catch {
      return null;
    }
  }

  /**
   * How the module describes its own monsters, by the name a group of them has. A game begun before
   * osrlib 2.36 keeps a copy of the adventure whose monsters have only an `intro`, which players no longer see.
   */
  private async learnFoes(bx: Sidecar | null) {
    this.foeText.clear();
    if (!bx) return;
    try {
      const id = await this.adventureId();
      if (!id) return;
      const doc = (await this.game.api.call("get_adventure_document", { path: { adventure_id: id }, role: "referee" })) as unknown as AdventureDocument;
      for (const m of doc.payload.monsters ?? []) this.foeText.set(m.display_name, m.player_intro || m.intro);
    } catch {
      // Without the adventure, its monsters go undescribed.
    }
  }

  /** The adventure's sea, when it has ports. */
  private async learnSea(bx: Sidecar | null) {
    const ports = Object.values(bx?.settlements ?? {}).some((s) => s.port);
    let doc: AdventureDocument | null = null;
    try {
      const id = ports ? await this.adventureId() : null;
      if (id) doc = (await this.game.api.call("get_adventure_document", { path: { adventure_id: id }, role: "referee" })) as unknown as AdventureDocument;
    } catch {
      // Without the adventure there's no telling water from land, so no ship sails.
    }
    await this.sea.opened(doc, bx);
  }

  /** Lay out each level's set pieces from the adventure. */
  private async learnSetPieces(bx: Sidecar | null) {
    this.setPieceLevels.clear();
    if (!bx?.set_pieces || !Object.keys(bx.set_pieces).length) return;
    try {
      const id = await this.adventureId();
      if (!id) return;
      // The document is the referee's to read, as the module's events' commands are the referee's to send.
      const doc = (await this.game.api.call("get_adventure_document", { path: { adventure_id: id }, role: "referee" })) as unknown as AdventureDocument;
      for (const d of doc.payload.dungeons) for (const l of d.levels) this.setPieceLevels.set(`${d.id}:${l.number}`, { pieces: levelSetPieces(l, d.id, bx), level: l });
    } catch {
      // Without the adventure, set pieces' things just aren't drawn; osrlib still keeps the party out of their cells.
    }
  }

  private drawViewport(c: Change | null) {
    const v = this.view;
    const h0 = here(v);
    const ex = currentLevel(v);
    this.viewport.setMonsters(v.encounter?.groups ?? []);
    if (v.location.kind === "wilderness") {
      $("where").textContent = v.travel?.chart.name ?? "";
      $("compass").textContent = "";
      return;
    }
    if (!h0 || !ex) {
      const stones = Array.from({ length: 6 }, (_, i) => this.events?.flag(`ward${i+1}.set`) === true);
      const bx = this.dialog.sidecar;
      const speaker = this.dialog.speakerId ?? (this.townAction && bx?.npcs?.[this.townAction] ? this.townAction : null);
      const service = this.menu && SERVICES.includes(this.menu) ? this.menu : null;
      const place = speaker ?? service;
      const s = this.settlement;
      const keeper = !speaker && service ? s?.services?.[service as ServiceId]?.keeper : undefined;
      const look = s?.look;
      const scene: VisitScene = { room: speaker ? bx?.npcs?.[speaker]?.room : undefined, view: look && ((hour, w, h) => settlementScene(look, s.size ?? "town", hour, w, h)) };
      const face = speaker ?? keeper;
      const guest = face ? speakerLook(bx, face) ?? npcPortrait(bx, face, 300) : null;
      const visit = v.mode === "town" && place ? townVisit(place, guest, v.hour ?? 12, stones, v.town_name, scene) : v.mode === "town" && look ? settlementScene(look, s.size ?? "town", v.hour ?? 12, 640, 400) : undefined;
      this.viewport.showTown(v.town_name, v.hour, stones, visit);
      $("where").textContent = v.town_name;
      $("compass").textContent = "";
      return;
    }
    const sp = this.setPieceLevels.get(`${h0.dungeon}:${h0.level}`);
    const level = sp ? withSetPieces(levelFromView(ex, this.game.lore), sp.pieces, sp.level) : levelFromView(ex, this.game.lore);
    const dressing = this.dialog.sidecar?.levels?.[`${h0.dungeon}:${h0.level}`];
    // A switch's fixture shows its state: the flag the switch keeps, true when it's on.
    const on = new Set(Object.keys(dressing?.fixtures ?? {}).filter((side) => this.events?.flag(switchFlag(h0.dungeon, h0.level, side)) === true));
    level.dress = { seed: `${h0.dungeon}:${h0.level}`, walls: dressing?.walls, doors: dressing?.doors, fixtures: dressing?.fixtures, on };
    // Opening a game jumps to the party; commands animate.
    const place = `${this.game.session?.id}:${h0.dungeon}:${h0.level}`;
    this.viewport.show(place, level, { x: h0.x, y: h0.y, facing: h0.facing }, lightKind(v, ex), !c?.cmd, { light: ex.light, levelNumber: h0.level, hour: v.hour, wallset: this.wallsetOf(h0.dungeon, h0.level) });
    if (c?.cmd?.command_type === "move_party" && c.outcome && !c.outcome.accepted) this.viewport.bump(c.cmd.direction as Dir);
    const area = this.game.areaHere();
    const dungeon = this.dungeonNames.get(h0.dungeon) ?? h0.dungeon;
    $("where").textContent = [dungeon, ex.name === dungeon ? null : ex.name || `Level ${h0.level}`, area?.name].filter(Boolean).join(" · ");
    $("compass").innerHTML = `${compass(h0.facing, 30)}<span>${COMPASS[h0.facing]} · ${h0.x},${h0.y}</span>`;
  }

  private drawRoster() {
    const battle = this.grid.active && this.menu !== "view";
    const sel = battle ? this.grid.actor : this.member?.id;
    const row = (m: MemberView) => {
      const small = isHireling(m);
      const available = !battle || this.grid.canSelect(m.id);
      const hp = Math.max(0, m.current_hp);
      const pct = m.max_hp ? Math.round((hp / m.max_hp) * 100) : 0;
      const cls = hp <= 0 ? "down" : hp < m.max_hp ? "hurt" : "";
      const conds = m.conditions.filter((x) => x !== "alive");
      return h(
        "tr",
        {
          class: [small ? "hireling" : "", m.id === sel ? "selected" : ""].filter(Boolean).join(" "),
          "aria-current": this.grid.active && m.id === this.grid.actor ? "step" : undefined,
          title: battle ? (available ? `Give ${m.name} orders` : "Waiting for their turn") : "Select: the member who acts in menus",
          "aria-disabled": String(!available),
          onclick: () => {
            if (battle) return this.grid.select(m.id);
            this.selected = m.id;
            this.render(null);
          },
        },
        h("td", { class: "who" }, svgEl(portraitSvg(lookFor(m.name), small ? 24 : 34, m.class_id)), m.name, h("small", { textContent: calling(m) }), conds.length ? h("span", { class: "cond", textContent: conds.join(", ") }) : null),
        h("td", { textContent: String(m.armour_class) }),
        h("td", { class: cls }, `${hp}/${m.max_hp}`, h("div", { class: "hpbar" }, h("i", { style: `width:${pct}%` }))),
      );
    };
    const hired = hirelings(this.view);
    $("roster").replaceChildren(
      ...characters(this.view).map(row),
      ...(hired.length ? [h("tr", { class: "roster-head" }, h("th", { colSpan: 3, scope: "rowgroup", textContent: "Hirelings" })), ...hired.map(row)] : []),
    );
    // More than six members need shorter rows, to leave room for the battle's panel.
    $("roster").classList.toggle("crowded", this.view.party.length > MAX_CHARACTERS);
  }

  private drawStatus() {
    const v = this.view;
    const s = v.supplies;
    const ex = currentLevel(v);
    const light = lightKind(v, ex);
    const burning = v.effects.find((e) => e.kind === "light");
    const lightText = !ex
      ? v.daytime === false
        ? "Night"
        : "Daylight"
      : light === "day"
        ? "Daylight"
        : light === "dark"
          ? "None: it's dark"
          : `${burning ? (this.game.names.get(burning.character_id) ?? "") + "'s " : ""}${burning?.light_source ?? "light"}${s?.light_burning_rounds ? `, ${Math.ceil(s.light_burning_rounds / 60)} turns left` : ""}`;
    const rows: [string, string][] = [
      ["Time", timeOfDay(v.hour, v.daytime)],
      ["Light", lightText],
      ["Torches", String(s?.torches ?? 0)],
      ["Food", s ? `${s.food_days} days` : "–"],
    ];
    if (v.fatigued) rows.push(["Party", v.exhausted ? "exhausted" : "fatigued"]);
    $("status").replaceChildren(...rows.flatMap(([k, val]) => [h("dt", { textContent: k }), h("dd", { textContent: val })]));
    // In a battle on the grid, the side panel is the battle's: the card, the order, the declarations.
    $("status").hidden = this.grid.active;
    $("battle-side").hidden = !this.grid.active;
    // ...and the declarations sit beside the log, under the battlefield.
    $("decl-side").hidden = !this.grid.active;
    $("play").classList.toggle("in-grid", this.grid.active);
  }

  private drawText() {
    const box = $("text");
    const lines = this.game.lines;
    if (this.shown > lines.length) {
      box.replaceChildren();
      this.shown = 0;
    }
    const upTo = lines.length;
    for (const line of lines.slice(this.shown, upTo)) box.append(h("p", { class: `${line.kind} new`, textContent: line.text }));
    this.shown = upTo;
    box.scrollTop = box.scrollHeight;
  }

  /** The overlay on the viewport for modes that aren't exploring. */
  private drawScene() {
    const v = this.view;
    const el = $("scene");
    el.className = "scene";
    el.hidden = false;
    const send = (cmd: AnyCommand) => () => void this.game.send(cmd);
    const names = this.game.names;
    if (v.mode !== "town") this.district = null;
    // The battle's last blows play out on the grid before the scene comes back.
    if (this.grid.busy || (this.field.busy && !this.field.fighting)) {
      el.hidden = true;
      return;
    }
    // A module's event takes the scene until the player answers it.
    if (this.dialog.open) {
      this.dialog.draw(el, v.mode === "town");
      return;
    }
    // A battle just won (or left): what it came to, until the player goes on.
    if (this.after && (v.mode === "exploring" || v.mode === "traveling")) {
      el.className = "scene center after-battle";
      el.replaceChildren(
        ...summaryPanel(this.after, v, () => {
          this.after = null;
          this.render(null);
        }),
      );
      return;
    }
    const actions = (this.events?.actions() ?? []).map((a) =>
      h("button", { type: "button", class: "event-action", "data-event": a.id, textContent: a.label, onclick: async () => {
        if (v.mode === "town") this.townAction = a.id;
        try {
          await this.events!.runAction(a.id);
        } finally {
          this.townAction = null;
          this.render(null);
        }
      } }),
    );
    if (this.home && v.mode === "town") {
      el.className = "scene center after-battle homecoming";
      const done = () => {
        this.home = null;
        this.render(null);
      };
      el.replaceChildren(...homecomingPanel(this.home, v, { pay: async () => (await this.payHirelings(), done()), done }));
      return;
    }
    switch (v.mode) {
      case "town": {
        const dungeons = this.adventureDungeons.length ? this.adventureDungeons : v.dungeons;
        const s = this.settlement;
        const open = openServices(v.town_services, s).filter((x) => x !== "hiring" || mostHired(hiringIn(this.dialog.sidecar, s)) > 0);
        // Hirelings already in the party's pay can be dismissed in any town.
        if (!open.includes("hiring") && hirelings(v).length) open.push("hiring");
        const parts = s?.districts ?? [];
        const part = parts.find((d) => d.id === this.district) ?? null;
        // In a district, its own doors; on the front page of a city, only what no district has.
        const inPart = (x: ServiceId) => (part ? part.services.includes(x) : !parts.some((d) => d.services.includes(x)));
        const visits = new Set(part ? part.events : actions.map((a) => a.dataset.event!).filter((id) => !parts.some((d) => d.events.includes(id))));
        const heavy = overloaded(this.game);
        const goWhy = !this.game.can("enter_dungeon")
          ? "Not now"
          : heavy.length
            ? `${heavy.map((m) => m.name).join(" and ")} ${heavy.length > 1 ? "carry" : "carries"} too much to move. Change coins at the treasure buyers, or hand some over.`
            : null;
        el.className = "scene top";
        el.replaceChildren(
          h("h2", { textContent: part ? `${v.town_name}: ${part.name}` : v.town_name }),
          h("p", { textContent: part?.about || v.town_description }),
          parts.length
            ? h(
                "div",
                { class: "actions districts", role: "group", "aria-label": "Districts" },
                ...[null, ...parts].map((d) => h("button", { type: "button", class: d === part ? "primary" : "", "aria-pressed": String(d === part), textContent: d?.name ?? "The whole city", onclick: () => this.goDistrict(d?.id ?? null) })),
              )
            : "",
          h(
            "div",
            { class: "actions" },
            ...open
              .filter(inPart)
              .map((id): [Menu, string] => [id, id === "sell" && !s?.services?.sell?.name ? "Sell treasure" : serviceName(id, s)])
              .map(([menu, label]) => h("button", { type: "button", class: this.menu === menu ? "primary" : "", "aria-pressed": String(this.menu === menu), textContent: label, onclick: () => this.toggle(menu) })),
          ),
          actions.some((a) => visits.has(a.dataset.event!)) ? h("div", { class: "actions" }, ...actions.filter((a) => visits.has(a.dataset.event!))) : "",
          v.travel && hungry(v) ? h("p", { class: "bad", textContent: `${hungry(v)} The shop sells rations and waterskins.` }) : "",
          v.travel
            ? h("div", { class: "actions" }, act("Set out", heavy.length ? goWhy : firstReason(v.travel.set_out_rejections.filter((r) => !unsettled(v) || r.code !== "town.retainers.unsettled"), names), () => this.setOut({ command_type: "set_out" } as AnyCommand), "primary"))
            : this.dungeonList(dungeons, goWhy),
        );
        return;
      }
      case "traveling":
        el.className = "scene top";
        el.replaceChildren(...this.road.panel(actions));
        return;
      case "encounter": {
        el.className = "scene top";
        if (this.road.active) {
          el.replaceChildren(...meetingPanel(this.game, this.member, this.road.chaseLines(), (label) => this.foeText.get(label), this.sea.aboard ? this.sea.slip() : null));
          return;
        }
        const enc = v.encounter!;
        const groups = enc.groups.filter((g) => !g.fled);
        const who = groups.map((g) => `${g.count} ${g.count === 1 ? g.label : g.label_plural}`).join(" and ");
        const near = Math.min(...groups.map((g) => g.distance_feet ?? Infinity));
        const lines: HTMLElement[] = [h("h2", { textContent: "Encounter!" })];
        lines.push(h("div", { class: "smallpics" }, ...groups.slice(0, 3).map((g) => pic(monsterSmallpic(g.family_id ?? g.label, g.count === 1 ? g.label : g.label_plural, 150, 112), "smallpic"))));
        lines.push(h("p", { textContent: `${capital(who)}, ${near} feet away.` }));
        for (const intro of new Set(groups.map((g) => g.intro || this.foeText.get(g.label)).filter(Boolean))) lines.push(h("p", { class: "read", textContent: intro }));
        const sur = this.game.surprise;
        if (sur?.party) lines.push(h("p", { textContent: "The party is caught off guard." }));
        if (sur?.monsters) lines.push(h("p", { textContent: "They haven't noticed the party yet." }));
        if (enc.stance) lines.push(h("p", { textContent: STANCE[enc.stance] ?? `They seem ${enc.stance}.` }));
        const m = this.member;
        const acts: HTMLElement[] = [
          act("Fight", firstReason(enc.engage_rejections, names), send({ command_type: "engage_battle" }), ""),
        ];
        if (this.game.can("parley") && m) acts.push(act(`Parley (${m.name})`, null, send({ command_type: "parley", character_id: m.id })));
        acts.push(act("Evade", firstReason(enc.evade_rejections.none, names), send({ command_type: "evade", drop: "none" })));
        if (!enc.evade_rejections.treasure?.length) acts.push(act("Evade, dropping treasure", null, send({ command_type: "evade", drop: "treasure" })));
        if (!enc.evade_rejections.food?.length) acts.push(act("Evade, dropping food", null, send({ command_type: "evade", drop: "food" })));
        if (this.game.can("wait")) acts.push(act("Wait", null, send({ command_type: "wait" })));
        for (const [id, rs] of Object.entries(enc.turn_undead_rejections)) {
          if (!rs?.length) acts.push(act(`Turn undead (${names.get(id) ?? id})`, null, send({ command_type: "turn_undead", character_id: id })));
        }
        // What the member giving orders could take from the pack before the fight.
        const itemName = (id: string) => v.item_names[id] ?? id.replace(/_/g, " ");
        const ready = ((m && enc.ready_items[m.id]) || []).filter((o) => !o.rejections.length);
        if (m && ready.length)
          acts.push(
            h(
              "select",
              {
                class: "small",
                "aria-label": `Ready a weapon or shield for ${m.name}`,
                onchange: (e: Event) => {
                  const item_id = (e.target as HTMLSelectElement).value;
                  if (item_id) void this.game.send({ command_type: "ready_item", character_id: m.id, item_id } as AnyCommand);
                },
              },
              h("option", { value: "", textContent: `Ready… (${m.name})` }),
              ...ready.map((o) => h("option", { value: o.item_id, textContent: `${itemName(o.item_id)}${o.puts_away.length ? `, putting away ${o.puts_away.map(itemName).join(" and ")}` : ""}` })),
            ),
          );
        el.replaceChildren(...lines, h("div", { class: "actions" }, ...acts));
        return;
      }
      case "battle":
        el.className = "scene top";
        el.replaceChildren(...this.field.panel());
        return;
      case "tactical":
        // The grid is the battle screen.
        el.hidden = true;
        return;
      case "victory":
      case "game_over": {
        el.className = "scene center";
        // Quote the line that closed the adventure, not the bookkeeping after it.
        const msgs = this.game.lines.filter((l) => l.kind === "msg");
        const closing = msgs.findLast((l) => /^The adventure is over/.test(l.text)) ?? msgs.at(-1);
        const last = (closing?.text ?? "").replace(/^The adventure is over: /, "");
        const wiped = v.mode === "game_over" && v.party.every((m) => m.conditions.includes("dead") || m.current_hp <= 0);
        el.classList.toggle("wiped", wiped);
        el.replaceChildren(
          h("h2", { textContent: v.mode === "victory" ? "Victory!" : wiped ? "The party has fallen" : "The adventure is over" }),
          h("p", { textContent: last }),
          ...(wiped ? [h("p", { class: "hint", textContent: `Here lie ${listOf(v.party.map((m) => `${m.name} the ${m.class_id === "normal_human" ? "porter" : m.class_name.toLowerCase()}`))}.` })] : []),
          ...(v.mode === "victory" && hirelings(v).length
            ? [h("p", { class: "hint", textContent: `The hirelings go no further. They hand over any treasure they carry${owed(v) ? `, and take the ${money(owed(v))} they're owed` : ""}, when the party travels on.` })]
            : []),
          h("div", { class: "actions" },
            v.mode === "victory" ? act("Next adventure", null, () => this.onJourney(this.game.session!.id), "primary") : null,
            act("Back to the title", null, () => this.onQuit(), ""),
          ),
        );
        return;
      }
      default:
        // Exploring: the area's picture, if the module gives it one, and the module's actions here
        // (talking to someone, using something), if any.
        {
          if (v.mode === "exploring")
            for (const f of usableHere(v)) actions.unshift(h("button", { type: "button", class: "event-action", textContent: f.use_label, disabled: f.use_rejections.length > 0, title: firstReason(f.use_rejections, names) ?? "", onclick: send({ command_type: "use_feature", feature_id: f.id }) }));
          const area = v.mode === "exploring" ? this.game.areaHere() : null;
          const loc = v.location;
          const art = area && this.dialog.sidecar?.art?.areas?.[`${loc.dungeon_id}:${loc.level_number}:${area.id}`];
          const picture = art ? areaArtMarkup(this.dialog.sidecar, art) : "";
          if (!actions.length && !picture) {
            el.hidden = true;
            break;
          }
          el.className = `scene top actions-only${picture ? " with-art" : ""}`;
          const pic = h("div", { class: "area-art" });
          pic.innerHTML = picture;
          el.replaceChildren(...(picture ? [h("div", { class: "event-body" }, pic, h("div", { class: "grow" }, h("h2", { textContent: area!.name || area!.id })))] : []), ...(actions.length ? [h("div", { class: "actions" }, ...actions)] : []));
        }
    }
  }

  private menusFor(): Menu[] {
    switch (this.view.mode) {
      case "exploring":
        return ["move", "area", "cast", "view", "encamp", "search", "look", "party", "journal"];
      case "town":
        return ["cast", "view", "party", "journal", ...SERVICES];
      case "traveling":
        return ["cast", "view", "encamp", "party", "journal"];
      case "encounter":
        return this.road.active ? ["view", "journal"] : ["area", "view", "journal"];
      case "tactical":
        return ["view"];
      default:
        return ["view"];
    }
  }

  private drawMenubar() {
    const labels: Record<Menu, [string, string]> = {
      move: ["Move", "↑"],
      area: ["Area", "M"],
      cast: ["Cast", "C"],
      view: ["View", "V"],
      encamp: ["Encamp", this.view.mode === "traveling" ? "R" : "E"],
      search: ["Search", "F"],
      look: ["Look", "L"],
      party: ["Party", "P"],
      journal: ["Journal", "J"],
      shop: ["Shop", ""],
      smith: ["Smith", ""],
      magic: ["Magic shop", ""],
      temple: ["Temple", ""],
      sell: ["Sell", ""],
      tavern: ["Tavern", ""],
      inn: ["Inn", ""],
      hiring: ["Hiring Hall", ""],
      harbour: ["Harbour", ""],
    };
    const items: HTMLElement[] = this.menusFor().filter((m) => !SERVICES.includes(m)).map((m) =>
      h(
        "button",
        { type: "button", "aria-pressed": String(this.menu === m), onclick: () => this.toggle(m) },
        labels[m][0],
        labels[m][1] ? h("kbd", { textContent: labels[m][1] }) : null,
      ),
    );
    // A battle on the grid: its commands come first.
    if (this.grid.active) items.unshift(...this.grid.menuItems(), h("span", { class: "sep" }));
    if (this.view.mode === "exploring") {
      items.unshift(
        h(
          "span",
          { class: "pad", role: "group", "aria-label": "Movement" },
          h("button", { type: "button", title: "Turn left (A or ←)", "aria-label": "Turn left", textContent: "↶", onclick: () => void this.turn(-1) }),
          h("button", { type: "button", title: "Forward (W or ↑)", "aria-label": "Forward", textContent: "↑", onclick: () => void this.forward() }),
          h("button", { type: "button", title: "Turn right (D or →)", "aria-label": "Turn right", textContent: "↷", onclick: () => void this.turn(1) }),
          h("button", { type: "button", title: "Turn around (S or ↓)", "aria-label": "Turn around", textContent: "⟲", onclick: () => void this.turn(2) }),
        ),
      );
    }
    items.push(h("span", { class: "spacer" }), h("button", { type: "button", class: "quiet", textContent: "Quit", onclick: () => this.onQuit() }));
    $("menubar").replaceChildren(...items);
  }

  // The Hiring Hall -------------------------------------------------------------------------------

  private async readBoard() {
    const s = this.game.session!.id;
    try {
      const offers = await board(this.game.api, s, this.view, hiringIn(this.dialog.sidecar, this.settlement), this.view.location.town_id ?? "");
      if (this.game.session?.id !== s) return;
      this.offers = offers;
      this.drawSheet();
    } catch (e) {
      this.game.say(`The Hiring Hall is shut: ${e instanceof Error ? e.message : String(e)}`, "bad");
    }
  }

  /** What the town's magic shop has left. */
  private async readShelf() {
    const s = this.game.session!.id;
    const goods = this.settlement?.magic?.goods ?? [];
    this.wares = null;
    try {
      const wares = await loadWares(this.game.api, s, this.view.location.town_id, goods);
      if (this.game.session?.id !== s) return;
      this.wares = wares;
      this.drawSheet();
    } catch (e) {
      this.wares = [];
      this.game.say(`The magic shop's shelves can't be read: ${e instanceof Error ? e.message : String(e)}`, "bad");
    }
  }

  private stock(at: "shop" | "smith") {
    return { sells: sells(at, openServices(this.view.town_services, this.settlement)), lacks: this.settlement?.lacks };
  }

  /** One piece of business at the hall at a time: a second click waits for the first to finish. */
  private hallBusy = false;
  private async atHall(work: (session_id: string) => Promise<unknown>) {
    if (this.hallBusy || this.game.busy) return;
    this.hallBusy = true;
    try {
      await work(this.game.session!.id);
    } catch (e) {
      this.game.say(e instanceof Error ? e.message : String(e), "bad");
    } finally {
      this.hallBusy = false;
    }
    await this.game.refresh();
    if (this.menu === "hiring") await this.readBoard();
  }

  private takeOn(o: Offer) {
    return this.atHall(async (s) => {
      const boss = employer(this.view);
      if (!boss) throw new Error("Nobody is fit to hire.");
      const id = await hire(this.game.api, s, o.doc, boss.id, o.terms);
      const order = inLine(await this.game.api.call("get_player_view", { path: { session_id: s } }), id);
      if (order) await this.game.api.call("send_command", { path: { session_id: s }, body: { command_type: "reorder_party", order } as AnyCommand });
      this.game.say(`${o.doc.name} joins the party for ${termsText(o.terms)}.`);
    });
  }

  private payHirelings() {
    return this.atHall((s) => settle(this.game.api, s, () => this.game.send({ command_type: "settle_retainers", bonuses: [] } as unknown as AnyCommand)));
  }

  private dismiss(m: MemberView) {
    if (!confirm(`Dismiss ${m.name}? They leave with their gear, once they're paid what they're owed.`)) return;
    return this.atHall(() => this.game.send({ command_type: "dismiss_retainer", member_id: m.id } as AnyCommand));
  }

  private bury(m: MemberView) {
    if (!confirm(`Bury ${m.name}? The temple can no longer raise them. Their belongings go to the party.`)) return;
    return this.atHall(async (s) => {
      if (!(await bury(this.game.api, s, this.view, m))) throw new Error(`${m.name} can't be buried now.`);
      this.game.say(`The party buries ${m.name}.`);
    });
  }

  /** Back to town: make up the experience the hirelings' shares cost, then sum up the adventure. */
  private async goHome(command_type: "travel_to_town" | "enter_town" = "travel_to_town") {
    const out = await this.game.send({ command_type } as AnyCommand);
    if (!out?.accepted) return;
    const events = out.events as Parameters<typeof homecoming>[0];
    const home = homecoming(events);
    if (!home) return;
    await makeUpXp(this.game.api, this.game.session!.id, this.view, events, home);
    if (home.madeUp) this.game.say(`The hirelings' shares of the experience are made up: ${home.madeUp} more for each character.`);
    this.home = home;
    await this.game.refresh();
  }

  /** Set out for a dungeon, or onto the map. Hirelings back from an adventure are paid first: the engine keeps the party in town until they are. */
  private async setOut(cmd: AnyCommand) {
    this.home = null;
    if (this.view.mode === "town" && unsettled(this.view)) await this.payHirelings();
    await this.game.send(cmd);
  }

  private toggle(m: Menu) {
    if (m === "shop" || m === "smith" || m === "magic") this.shopFeedback.reset();
    this.menu = this.menu === m || m === "move" ? null : m;
    if (this.menu === "view" && this.grid.actor) this.selected = this.grid.actor;
    if (this.grid.active) this.drawRoster();
    if (this.menu === "magic") void this.readShelf();
    if ((this.menu === "shop" || this.menu === "smith") && !this.catalog)
      void loadCatalog(this.game.api).then(
        (c) => {
          this.catalog = c;
          this.drawSheet();
        },
        (e: unknown) => this.game.say(`The shop is shut: ${e instanceof Error ? e.message : String(e)}`, "bad"),
      );
    if (this.menu === "hiring") void this.readBoard();
    if (this.menu === "magic" && !this.shopSpells)
      void loadShopSpells(this.game.api).then(
        (s) => {
          this.shopSpells = s;
          this.drawSheet();
        },
        (e: unknown) => this.game.say(`The magic shop is shut: ${e instanceof Error ? e.message : String(e)}`, "bad"),
      );
    if (this.view.mode === "town") {
      this.drawViewport(null);
      this.drawScene();
    }
    this.drawMenubar();
    this.drawSheet();
  }

  // Movement ------------------------------------------------------------------------------------

  private async turn(by: number) {
    if (this.dialog.open || this.events?.busy) return;
    const h0 = here(this.view);
    if (!h0 || !this.game.can("turn_party")) return;
    await this.game.send({ command_type: "turn_party", facing: turned(h0.facing, by) as Direction });
  }

  /** Step forward. Walking into a closed door tries to open it, as in UA. */
  private async forward() {
    const v = this.view;
    const h0 = here(v);
    const ex = currentLevel(v);
    if (!h0 || !ex || !this.game.can("move_party") || this.dialog.open || this.events?.busy) return;
    const side = sideOf(ex, h0.x, h0.y, h0.facing);
    if (side?.kind === "door" && !side.door_open && this.game.can("open_door")) {
      const out = await this.game.send({ command_type: "open_door", direction: h0.facing as Direction });
      if (out && !out.accepted) {
        this.menu = "look";
        this.render(null);
      }
      return;
    }
    await this.game.send({ command_type: "move_party", direction: h0.facing as Direction });
  }

  private key(e: KeyboardEvent) {
    if (!this.game.view || $("play").hidden || document.querySelector("dialog[open]")) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (!this.menu && this.grid.key(e)) {
      e.preventDefault();
      return;
    }
    if (k === "escape" && this.menu) {
      this.toggle(this.menu);
      e.preventDefault();
      return;
    }
    if (!this.menu && !this.dialog.open && this.field.key(e)) return e.preventDefault();
    if (this.view.mode === "traveling") {
      // Q W E A S D are the six ways here, so Encamp moves to R.
      if (!this.menu && !this.dialog.open && this.road.key(e)) return e.preventDefault();
      if (KEY_WAYS.includes(k)) return;
    }
    const exploring = this.view.mode === "exploring";
    const moves: Record<string, () => Promise<void>> = {
      arrowup: () => this.forward(),
      w: () => this.forward(),
      arrowleft: () => this.turn(-1),
      a: () => this.turn(-1),
      arrowright: () => this.turn(1),
      d: () => this.turn(1),
      arrowdown: () => this.turn(2),
      s: () => this.turn(2),
    };
    if (exploring && moves[k]) {
      e.preventDefault();
      if (this.menu === "area" || this.menu === "look") {
        // Keep the map or the surroundings open while walking.
      } else this.menu = null;
      void moves[k]!();
      return;
    }
    if (this.dialog.open) return;
    const hot: Record<string, Menu> = { m: "area", c: "cast", v: "view", e: "encamp", f: "search", l: "look", p: "party", j: "journal" };
    const m = this.view.mode === "traveling" && k === "r" ? "encamp" : hot[k];
    if (m && this.menusFor().includes(m)) {
      e.preventDefault();
      this.toggle(m);
    }
  }

  // Menu panels ----------------------------------------------------------------------------------

  private drawSheet() {
    const sheet = $("sheet");
    // The skyline in town, and the view behind a character sheet, need little room; the panels need more.
    $("play").classList.toggle("roomy", this.game.view?.mode === "town" || this.menu === "view" || this.menu === "party");
    $("play").classList.toggle("in-town", this.game.view?.mode === "town");
    $("play").classList.toggle("on-road", this.road.active && !this.grid.active);
    $("play").classList.toggle("fighting", this.game.view?.mode === "tactical" || this.grid.busy);
    const mapview = $("mapview");
    mapview.hidden = this.menu !== "area";
    if (this.menu === "area") mapview.replaceChildren(...this.areaSheet());
    if (!this.menu || this.menu === "move" || this.menu === "area") {
      sheet.hidden = true;
      return;
    }
    sheet.hidden = false;
    const title = (text: string, ...extra: (HTMLElement | null)[]) =>
      h("h2", {}, h("span", { textContent: text }), ...extra, h("button", { type: "button", class: "quiet close", textContent: "Close", onclick: () => this.toggle(this.menu!) }));
    const m = this.member;
    const select = (id: string) => {
      this.selected = id;
      this.render(null);
    };
    const body = {
      area: () => this.areaSheet(),
      look: () => this.lookSheet(),
      search: () => this.searchSheet(),
      encamp: () => this.encampSheet(),
      view: () => (m ? characterSheet(this.game, m, select) : []),
      cast: () => this.castSheet(),
      party: () => partySheet(this.game, m),
      journal: () => this.journalSheet(),
      shop: () => (m ? shopSheet(this.game, m, this.catalog, this.shopFeedback, this.stock("shop")) : []),
      smith: () => (m ? shopSheet(this.game, m, this.catalog, this.shopFeedback, this.stock("smith")) : []),
      magic: () => (m ? magicShopSheet(this.game, m, this.shopSpells, this.shopFeedback, { town_id: this.view.location.town_id, wares: this.settlement?.magic?.goods ? this.wares : [], scrolls: this.settlement?.magic?.scrolls }) : []),
      temple: () => templeSheet(this.game, this.settlement?.healing),
      sell: () => sellSheet(this.game),
      tavern: () => tavernSheet(this.game, this.rumours(), !!this.settlement?.services?.tavern?.about),
      inn: () => innSheet(this.game, openServices(this.view.town_services, this.settlement).includes("tavern") ? [] : this.rumours()),
      hiring: () => hallSheet(this.game, this.offers, mostHired(hiringIn(this.dialog.sidecar, this.settlement)), { hire: (o) => this.takeOn(o), pay: () => this.payHirelings(), dismiss: (x) => this.dismiss(x), bury: (x) => this.bury(x) }),
      harbour: () => this.sea.sheet(this.settlement?.port),
      move: () => [],
    }[this.menu]();
    const heads: Record<Menu, string> = { area: "Area", look: "Look", search: "Search", encamp: "Encamp", view: "Character", cast: "Cast", move: "", journal: "Journal", party: "Party", shop: "Shop", smith: "Smith", magic: "Magic shop", temple: "Temple", sell: "Treasure buyers", tavern: "Tavern", inn: "Inn", hiring: "Hiring Hall", harbour: "Harbour" };
    const spot = SERVICES.includes(this.menu) ? this.settlement?.services?.[this.menu as ServiceId] : undefined;
    if (spot?.about) body.unshift(h("p", { class: "read", textContent: spot.about }));
    sheet.replaceChildren(title(spot?.name || heads[this.menu], h("span", { class: "hint", textContent: this.member ? `acting: ${this.member.name}` : "" })), ...body);
  }

  /** Quests with their objectives, then the journal, newest first, with who said each line. */
  private journalSheet(): HTMLElement[] {
    const v = this.view;
    const done = (s: string) => s === "completed" || s === "done";
    const quests = v.quests.map((q) => {
      const failed = q.status === "failed";
      const allDone = !failed && q.objectives.length > 0 && q.objectives.every((o) => done(o.state));
      return h(
        "div",
        { class: `item quest${failed ? " failed" : allDone ? " done" : ""}` },
        h("strong", { textContent: `${q.name}${failed ? " (failed)" : allDone ? " ✓" : ""}` }),
        q.narrative ? h("p", { class: "read" }, q.speaker ? h("em", { textContent: `${q.speaker}: ` }) : null, q.narrative) : null,
        h("ul", { class: "objectives" }, ...q.objectives.map((o) => h("li", { class: o.state, textContent: `${done(o.state) ? "✓ " : "○ "}${o.name}` }))),
      );
    });
    const lines = [...v.journal].reverse().map((j) => h("p", { class: "read" }, j.speaker ? h("strong", { textContent: `${j.speaker}: ` }) : null, j.text));
    return [
      h("h3", { textContent: "Quests" }),
      quests.length ? h("div", { class: "grid" }, ...quests) : h("p", { class: "hint", textContent: "No quests yet." }),
      h("h3", { textContent: "Journal" }),
      lines.length ? h("div", { class: "item wide journal" }, ...lines) : h("p", { class: "hint", textContent: "Nothing written yet." }),
    ];
  }

  private areaSheet(): HTMLElement[] {
    const v = this.view;
    const ex = currentLevel(v);
    if (!ex) return [];
    return [areaMap(ex, here(v), this.game.lore) as unknown as HTMLElement];
  }

  private lookSheet(): HTMLElement[] {
    const v = this.view;
    const h0 = here(v)!;
    const ex = currentLevel(v)!;
    const m = this.member;
    const names = this.game.names;
    const send = (cmd: AnyCommand) => () => void this.game.send(cmd);
    const out: HTMLElement[] = [];
    const area = this.game.areaHere();
    out.push(h("p", { class: "read", textContent: area ? `${area.name}. ${area.description}` : "A passage of bare stone." }));

    // Locks and traps go to the party's best thief who may try, whoever is selected.
    const hand = (rejections: Record<string, unknown[] | undefined>) => {
      const thieves = v.party.filter((x) => x.class_id === "thief" && x.current_hp > 0 && !rejections[x.id]?.length).sort((a, b) => b.level - a.level);
      return m?.class_id === "thief" && !rejections[m.id]?.length ? m : (thieves[0] ?? m);
    };
    const by = (label: string, who: MemberView) => (who.id === m?.id ? label : `${label} (${who.name})`);

    // Doors on the sides of the cell.
    const doors = DIRS.map((d) => ({ d, e: sideOf(ex, h0.x, h0.y, d) })).filter((x) => x.e?.kind === "door");
    if (doors.length) {
      out.push(h("h3", { textContent: "Doors" }));
      const grid = h("div", { class: "grid" });
      for (const { d, e } of doors) {
        const look = doorLook(e!, this.game.lore[doorRef(h0.dungeon, h0.level, h0.x, h0.y, d)]);
        const tags = [look.open ? "open" : "closed", look.stuck && "stuck", look.locked && "locked", look.held && "held", look.wedged && "wedged"].filter(Boolean) as string[];
        const dir = d as Direction;
        const acts: HTMLElement[] = [];
        if (look.open) acts.push(act("Close", this.game.can("close_door") ? null : "Not now", send({ command_type: "close_door", direction: dir })));
        else {
          acts.push(act("Open", this.game.can("open_door") ? null : "Not now", send({ command_type: "open_door", direction: dir })));
          if (m) {
            acts.push(act("Force", look.stuck ? null : look.locked ? "It's locked." : "Try opening it first.", send({ command_type: "force_door", direction: dir, character_id: m.id })));
            const pick = hand(e!.pick_lock_rejections) ?? m;
            acts.push(act(by("Pick lock", pick), firstReason(e!.pick_lock_rejections[pick.id], names), send({ command_type: "pick_lock", direction: dir, character_id: pick.id })));
            acts.push(act("Listen", firstReason(e!.listen_rejections[m.id], names), send({ command_type: "listen_at_door", direction: dir, character_id: m.id })));
          }
          acts.push(act("Wedge shut", this.game.can("wedge_door") ? null : "Not now", send({ command_type: "wedge_door", direction: dir })));
        }
        grid.append(
          h(
            "div",
            { class: "item" },
            h("strong", { textContent: `${capital(DIR_WORD[d]!)} door` }),
            ...tags.map((t) => h("span", { class: `tag ${t}`, textContent: t })),
            h("div", { class: "acts" }, ...acts),
          ),
        );
      }
      out.push(grid);
    }

    // Features on the cell, and anything dropped here.
    const usable = usableHere(v);
    const feats = ex.features.filter((f) => v.features_here.includes(f.id) || usable.includes(f));
    const pile = h0 ? (v.piles as Record<string, { contents?: { item_id: string; quantity: number }[]; coins_gp_value?: number }>)[`cell:${h0.dungeon}:${h0.level}:${h0.x},${h0.y}`] : undefined;
    if (feats.length || pile) {
      out.push(h("h3", { textContent: "Here" }));
      const grid = h("div", { class: "grid" });
      if (pile) {
        const things = (pile.contents ?? []).map((c) => (c.quantity > 1 ? `${c.quantity} ${v.item_names_plural[c.item_id] ?? c.item_id}` : (v.item_names[c.item_id] ?? c.item_id)));
        if (pile.coins_gp_value) things.push(`coins worth ${pile.coins_gp_value} gp`);
        grid.append(
          h(
            "div",
            { class: "item" },
            h("span", { class: "read", textContent: `Dropped here: ${things.join(", ") || "odds and ends"}.` }),
            h("div", { class: "acts" }, act(m ? `Pick up (${m.name})` : "Pick up", this.game.can("take_treasure") ? null : "Not now.", send({ command_type: "take_treasure", feature_id: "pile", ...(m ? { recipient_id: m.id } : {}) } as AnyCommand))),
          ),
        );
      }
      for (const f of feats) {
        const acts: HTMLElement[] = [];
        if (f.kind === "treasure_cache" || f.kind === "generated_cache") {
          if (m) {
            const eyes = hand(f.inspect_rejections) ?? m;
            const hands = hand(f.remove_trap_rejections) ?? m;
            acts.push(act(by("Inspect for traps", eyes), firstReason(f.inspect_rejections[eyes.id], names), send({ command_type: "inspect_treasure", character_id: eyes.id, feature_id: f.id })));
            if (f.trap_state === "found") acts.push(act(by("Remove trap", hands), firstReason(f.remove_trap_rejections[hands.id], names), send({ command_type: "remove_treasure_trap", character_id: hands.id, feature_id: f.id })));
          }
          acts.push(act("Take", f.emptied ? "It's empty." : f.guarded ? "Monsters guard it." : null, send({ command_type: "take_treasure", feature_id: f.id })));
        }
        if (f.use_label) acts.push(act(f.use_label, firstReason(f.use_rejections, names), send({ command_type: "use_feature", feature_id: f.id })));
        grid.append(
          h(
            "div",
            { class: "item" },
            f.kind === "treasure_cache" || f.kind === "generated_cache" ? pic(itemIcon(f.emptied ? "sack_small" : "coins", { size: 40 })) : null,
            h("span", { class: "read", textContent: f.description || (f.kind === "treasure_cache" || f.kind === "generated_cache" ? "Treasure lies here." : "Something of interest.") }),
            f.emptied ? h("span", { class: "tag", textContent: "emptied" }) : null,
            f.trap_state ? h("span", { class: "tag locked", textContent: `trap ${f.trap_state}` }) : null,
            h("div", { class: "acts" }, ...acts),
          ),
        );
      }
      out.push(grid);
    }

    // Ways on and out.
    const ways: HTMLElement[] = [];
    for (const t of ex.transitions) {
      if (t.position[0] !== h0.x || t.position[1] !== h0.y || t.side) continue;
      const word = { stairs_up: "Climb the stairs up", stairs_down: "Take the stairs down", trapdoor: "Drop through the trapdoor", chute: "Slide down the chute", passage: "Take the passage" }[t.kind];
      ways.push(act(word, this.game.can("use_stairs") ? null : "Not now", send({ command_type: "use_stairs" })));
    }
    if (v.travel && !v.travel.leave_dungeon_rejections.length) ways.push(act("Go outside", null, send({ command_type: "leave_dungeon" } as AnyCommand)));
    if (v.can_travel_to_town) ways.push(act(`Leave for ${v.town_name}`, null, () => this.goHome()));
    if (ways.length) out.push(h("h3", { textContent: "Ways out" }), h("div", { class: "acts" }, ...ways));
    if (!doors.length && !feats.length && !ways.length) out.push(h("p", { class: "hint", textContent: "Nothing else here. Search to look for what's hidden." }));
    return out;
  }

  private searchSheet(): HTMLElement[] {
    const v = this.view;
    const names = this.game.names;
    const kinds: [string, string, string][] = [
      ["secret_doors", "Secret doors", "Elves find them most often."],
      ["room_traps", "Traps", "Dwarves are best at this."],
      ["construction", "Construction", "Sloping passages, shifting walls: dwarves notice."],
    ];
    const grid = h("div", { class: "grid" });
    for (const [kind, label, hint] of kinds) {
      const acts = v.party
        .filter((m) => m.current_hp > 0)
        .map((m) => act(m.name, firstReason(v.search_rejections[m.id]?.[kind], names), () => void this.game.send({ command_type: "search", character_id: m.id, kind: kind as "secret_doors" })));
      grid.append(h("div", { class: "item" }, h("strong", { textContent: label }), h("span", { class: "why", textContent: hint }), h("div", { class: "acts" }, ...acts)));
    }
    return [h("p", { class: "hint", textContent: "A search takes a turn. Each member can search for each kind once per place." }), grid];
  }

  private encampSheet(): HTMLElement[] {
    const v = this.view;
    const send = (cmd: AnyCommand) => () => void this.game.send(cmd);
    const out: HTMLElement[] = [];
    // At sea a night is a night at anchor, and that belongs to the ship's panel.
    if (this.game.can("rest") && !this.sea.aboard) {
      out.push(
        h("h3", { textContent: "Rest" }),
        h(
          "div",
          { class: "acts" },
          act("A turn", null, send({ command_type: "rest", kind: "turn" })),
          act("The night", null, send({ command_type: "rest", kind: "night" })),
          act("A full day", null, send({ command_type: "rest", kind: "day" })),
        ),
      );
    }
    if (this.game.can("light_source") || this.game.can("extinguish_source")) {
      out.push(h("h3", { textContent: "Light" }));
      const grid = h("div", { class: "grid" });
      const burning = new Set(v.effects.filter((e) => e.kind === "light").map((e) => e.character_id));
      // The porter was hired to hold the light, so they come first.
      const bearer = (x: MemberView) => isHireling(x) && x.class_id === "normal_human";
      for (const m of v.party.filter((x) => x.current_hp > 0).sort((a, b) => Number(bearer(b)) - Number(bearer(a)))) {
        const items = carried(m);
        // A light needs a tinder box, or a flame already burning in the party.
        const why = items.includes("tinder_box") || burning.size ? null : "Needs a tinder box.";
        const acts: HTMLElement[] = [];
        if (burning.has(m.id)) acts.push(act("Put out", null, send({ command_type: "extinguish_source", character_id: m.id })));
        else {
          if (items.includes("torch")) acts.push(act("Light a torch", why, send({ command_type: "light_source", character_id: m.id, item_id: "torch", until_lit: true })));
          if (items.includes("lantern")) acts.push(act("Light the lantern", why, send({ command_type: "light_source", character_id: m.id, item_id: "lantern", until_lit: true })));
        }
        if (acts.length) grid.append(h("div", { class: "item" }, h("strong", { textContent: m.name }), burning.has(m.id) ? h("span", { class: "tag open", textContent: "carrying a light" }) : null, h("div", { class: "acts" }, ...acts)));
      }
      out.push(grid.childElementCount ? grid : h("p", { class: "hint", textContent: "Nobody carries a torch or a lantern." }));
    }
    const label = h("input", { type: "text", placeholder: "Save name", value: `${v.adventure_name}, ${timeOfDay(v.hour, v.daytime)}` });
    out.push(
      h("h3", { textContent: "Game" }),
      h(
        "div",
        { class: "acts" },
        label,
        act("Save", null, async () => {
          try {
            const saved = await this.game.api.call("save_session", { path: { session_id: this.game.session!.id }, body: { label: label.value || "Saved game" } });
            if (!saved.adventure_id) await carryEdition(this.game.session!.id, saved.id);
            this.game.say(`Saved: ${label.value || "Saved game"}.`, "info");
          } catch (err) {
            alert(`Could not finish saving. Keep this game open and check browser storage. ${String(err)}`);
          }
          this.render(null);
        }),
        act("Quit to the title", null, () => this.onQuit()),
      ),
    );
    return out;
  }

  private castSheet(): HTMLElement[] {
    const v = this.view;
    const h0 = here(v);
    const out: HTMLElement[] = [];
    const casters = v.party.filter((m) => m.spell_slots.some((n) => n > 0));
    if (!casters.length) return [h("p", { textContent: "Nobody in the party casts spells." })];
    for (const m of casters) {
      const copies = (m.memorized_spells as { spell_id: string; reversed?: boolean }[]) ?? [];
      const card = h("div", { class: "item" }, h("strong", { textContent: m.name }));
      if (!m.spell_book.length && m.learnable_spells.length)
        card.append(h("p", { class: "hint" }, "Empty spell book. Buy an arcane scroll at the Magic shop. Open View, select this caster and choose Record beside the scroll." + (m.needs_sleep_to_prepare ? " Rest at the inn before preparing again." : " Return here to prepare spells.")));
      else if (m.can_prepare_now) card.append(prepareForm(this.game, m));
      else card.append(h("p", {class:"hint",textContent:m.needs_sleep_to_prepare ? "Rest overnight before preparing a new list." : "Cannot prepare spells right now."}));
      card.append(h("strong",{}, copies.length ? "Memorized" : "No spells memorized"));
      const seen = new Set<string>();
      for (const c of copies) {
        const key = `${c.spell_id}:${c.reversed ? 1 : 0}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const count = copies.filter((x) => x.spell_id === c.spell_id && !!x.reversed === !!c.reversed).length;
        const name = (c.reversed ? v.reversed_spell_names : v.spell_names)[c.spell_id] ?? c.spell_id;
        const modes = (c.reversed ? v.reversed_spell_modes : v.spell_modes)[c.spell_id] ?? [];
        const acts: HTMLElement[] = [];
        for (const mode of modes) {
          const label = modes.length > 1 ? mode.display_name : "Cast";
          const base = { command_type: "cast_spell" as const, character_id: m.id, spell_id: c.spell_id, mode: mode.key, reversed: !!c.reversed };
          const cast = (targets?: string[]) => () => void this.game.send({ ...base, ...(targets ? { targets } : {}) } as AnyCommand);
          if (mode.target_group === "required") {
            acts.push(act(label, "Cast it in battle.", () => {}));
          } else if (mode.accepts_doors) {
            if (!v.door_targets.length) acts.push(act(label, "No door beside the party.", () => {}));
            for (const d of v.door_targets) acts.push(act(`${label}: ${d.direction} door`, null, cast([d.ref])));
          } else if (mode.max_targets === 0 || mode.min_targets === 0) {
            acts.push(act(label, null, cast(mode.accepts_cells && h0 ? [`cell:${h0.dungeon}:${h0.level}:${h0.x},${h0.y}`] : undefined)));
          } else {
            for (const t of v.party) acts.push(act(`${label}: ${t.name}`, null, cast([t.id])));
          }
        }
        card.append(h("p", {}, h("span", { textContent: `${name}${count > 1 ? ` ×${count}` : ""}` }), h("div", { class: "acts" }, ...acts)));
      }
      out.push(card);
    }
    return [h("div", { class: "grid spell-cards" }, ...out)];
  }
}

const KEY_WAYS = ["q", "w", "e", "a", "s", "d"];
const STANCE: Record<string, string> = {
  attacks: "They attack!",
  hostile: "They look hostile.",
  uncertain: "They seem uncertain.",
  indifferent: "They seem indifferent.",
  friendly: "They seem friendly.",
};

/** The catalog ids of what a member carries. */
function carried(m: MemberView): string[] {
  return ((m.inventory as { items?: { template?: { id?: string } }[] }).items ?? []).map((i) => i.template?.id ?? "");
}

function capital(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function listOf(xs: string[]) {
  return xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}

/** An SVG string as an element. */
function pic(svg: string, cls = "item-pic"): HTMLElement {
  const el = h("span", { class: cls });
  el.innerHTML = svg;
  return el;
}
