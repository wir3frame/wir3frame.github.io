// Balance, the six new sites: see cinder-balance.ts.
import { it } from "vitest";
import { holdSites } from "./cinder-balance";

it("can be won: the lair, the watchtower and the sea cave", () => holdSites("hearthlands", "thornwood", "coast"), 600_000);
it("can be won: the hill fort, the steading and the drowned temple", () => holdSites("downs", "rimefang", "marches"), 600_000);
