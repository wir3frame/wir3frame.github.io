// Balance, the lands of levels 1 to 3: see cinder-balance.ts.
import { it } from "vitest";
import { holdLand } from "./cinder-balance";

it.each(["hearthlands", "thornwood", "coast", "downs"] as const)("%s keeps its promises", (zone) => holdLand(zone), 3_000_000);
