// The rules of the sea (WILDERNESS-PLAN W8). osrlib marches a party over land and has nothing for ships, so this
// is the one place where BX makes the rules' rolls itself. Everything here is from the System Reference
// Document's waterborne adventuring, water vessels, specialists and evasion rules, except what's marked as
// BX's own. No drawing, no engine and no saved game: module/voyage.ts uses it to move a ship.
import type { HexDirection, Terrain } from "../engine/bxapi";
import { HEX_DIRS } from "../hex/geometry";

/** Shown wherever these rules decide something, so nobody takes them for the engine's. */
export const SEA_NOTE = "Sailing is BX's own: osrlib has no ships yet. Wind, courses, encounters and wrecks follow the System Reference Document's rules, and BX rolls the dice.";

/** Rolls dice on the record: "2d6". */
export type Roll = (dice: string) => Promise<number>;

export const MILES_PER_HEX = 6;
/** Land can be seen 24 miles off. */
export const SIGHT = 24 / MILES_PER_HEX;
/** Twelve hours under sail, in the engine's ten-second rounds. The ship lies at anchor by night (BX's own). */
export const SAILING_DAY = 12 * 360;
/** How far from land a boat that isn't seaworthy will go, in hexes. The rules say only "coastal waters": the number is BX's. */
export const COASTAL = 2;

// Ships --------------------------------------------------------------------------------------------

export const SHIP_KINDS = ["boat", "small", "warship", "longship", "large"] as const;
export type ShipKind = (typeof SHIP_KINDS)[number];

export interface ShipRules {
  name: string;
  price_gp: number;
  /** Miles a day under sail, and under oars. */
  sails: number;
  rows?: number;
  /** Feet a round in an encounter. */
  speed: number;
  seaworthy: boolean;
  captain: boolean;
  sailors: number;
  oarsmen: number;
}

export const SHIPS: Record<ShipKind, ShipRules> = {
  boat: { name: "sailing boat", price_gp: 2_000, sails: 72, speed: 120, seaworthy: false, captain: false, sailors: 1, oarsmen: 0 },
  small: { name: "small sailing ship", price_gp: 5_000, sails: 90, speed: 150, seaworthy: true, captain: true, sailors: 10, oarsmen: 0 },
  warship: { name: "small warship", price_gp: 6_600, sails: 90, speed: 150, seaworthy: true, captain: true, sailors: 10, oarsmen: 0 },
  longship: { name: "longship", price_gp: 15_000, sails: 90, rows: 18, speed: 150, seaworthy: true, captain: true, sailors: 75, oarsmen: 0 },
  large: { name: "large sailing ship", price_gp: 20_000, sails: 72, speed: 120, seaworthy: true, captain: true, sailors: 20, oarsmen: 0 },
};

/** Gold a month. */
export const WAGES = { captain: 250, navigator: 150, sailor: 10, oarsman: 2 };
export const MONTH = 30 * 8640;
export const WEEK = 7 * 8640;

export function wagesFor(kind: ShipKind, navigator: boolean): number {
  const s = SHIPS[kind];
  return (s.captain ? WAGES.captain : 0) + (navigator ? WAGES.navigator : 0) + s.sailors * WAGES.sailor + s.oarsmen * WAGES.oarsman;
}

/** BX's own price, since the rules have none: a week's wages and a hundredth of what the ship costs, to the next 10 gp. */
export const charterFor = (kind: ShipKind, navigator: boolean) => Math.ceil((wagesFor(kind, navigator) / 4 + SHIPS[kind].price_gp / 100) / 10) * 10;
/** BX's own: a used ship fetches half its price. */
export const resaleOf = (kind: ShipKind) => SHIPS[kind].price_gp / 2;
/** BX's own: 5 gp a head for each day at sea, meals included. */
export const FARE_A_DAY = 5;
/** What a passenger sails on. */
export const PACKET: ShipKind = "small";

export const hexesADay = (miles: number) => Math.floor(miles / MILES_PER_HEX);

// The day's rolls -----------------------------------------------------------------------------------

export type Weather = "calm" | "fair" | "gale";
/** 2d6 each day: on a 2 there's no wind, and on a 12 a gale. */
export const weatherOf = (roll: number): Weather => (roll <= 2 ? "calm" : roll >= 12 ? "gale" : "fair");
/** How many hexes a ship makes in a day of this weather. In a gale it's swept along at three times its speed. */
export function reach(kind: ShipKind, w: Weather): number {
  const s = SHIPS[kind];
  return w === "calm" ? hexesADay(s.rows ?? 0) : hexesADay(s.sails) * (w === "gale" ? 3 : 1);
}

/** Chances in six of going astray today. Out of sight of land and without a navigator, it's certain. */
export const lostInSix = (land_in_sight: boolean, navigator: boolean) => (navigator || land_in_sight ? 2 : 6);
/** Chances in six of meeting something, each day. A module's zone may say otherwise, as it may on land. */
export const MEETING_IN_SIX = 2;

/** This many sixths of a turn clockwise. */
export const turned = (d: HexDirection, sixths: number): HexDirection => HEX_DIRS[(((HEX_DIRS.indexOf(d) + sixths) % 6) + 6) % 6]!;
/** Where a gale takes a ship that means to go this way: on a 1 the way it wants, and each point after that 60° further round. */
export const galeWay = (d: HexDirection, d6: number) => turned(d, d6 - 1);
/** Blown onto land, a ship is wrecked three times in four, and otherwise finds shelter. In percent. */
export const WRECK = 75;
/** A boat that isn't seaworthy is swamped and sinks in a gale four times in five, unless it can be beached. In percent. */
export const SWAMPED = 80;
/** Chances in six of finding somewhere to beach a boat: certain on open ground. */
export const beachInSix = (t: Terrain) => (["clear", "grassland", "settled", "city", "desert"].includes(t) ? 6 : 2);

// Meetings ------------------------------------------------------------------------------------------

/** How far off they're sighted, in feet: 4d6 × 10 yards, or 1d4 × 10 if either side is surprised. */
export const SIGHTED = { dice: "4d6", surprised: "1d4", feet: 30 };
/** Chances in six of being surprised. What lives in the water is never surprised by a ship. */
export const SURPRISED = 2;

/** The chance in a hundred of getting away over water, from both sides' feet a round. */
export function awayInHundred(ours: number, theirs: number): number {
  const slower = theirs - ours;
  if (slower < 0) return 80;
  return slower <= 30 ? 50 : slower <= 60 ? 40 : slower <= 90 ? 35 : slower <= 120 ? 25 : 10;
}

/** How somebody comes at a ship. */
export type FoeKind = "ship" | "swimmers";
/** People who swim rather than sail. */
const AT_HOME_IN_WATER = new Set(["merman", "lizard_man"]);
export const foeKind = (id: string, categories: readonly string[]): FoeKind => (categories.includes("person") && !AT_HOME_IN_WATER.has(id) ? "ship" : "swimmers");
/** What pirates, buccaneers and merchants sail. */
export const theirShip = (id: string): ShipKind => (id === "trader" ? "large" : id === "normal_human" ? "boat" : "warship");

/** Who's met on open water that no zone of the module covers: the ocean's people and its swimmers, a d12 each. */
export const OCEAN = {
  /** Of eight, how many are people. The rules' dragons and flyers are left to the module's own tables. */
  people: 3,
  person: ["buccaneer", "buccaneer", "buccaneer", "trader", "trader", "trader", "trader", "trader", "pirate", "pirate", "pirate", "pirate"],
  swimmer: [
    "dragon_turtle",
    "sea_serpent_lesser",
    "merman",
    "octopus_giant",
    "sea_dragon",
    "sea_serpent_lesser",
    "bull_shark",
    "mako_shark",
    "sea_snake",
    "squid_giant",
    "saltwater_termite",
    "killer_whale",
  ],
  /** How many of them reach the party (BX's own): a ship's crew holds the rest at the rail. */
  crew: "1d4+4",
  beasts: { merman: "1d4+4", bull_shark: "1d3", mako_shark: "1d3", sea_snake: "1d4", saltwater_termite: "1d3" } as Record<string, string>,
};
