// Balance, the lands of levels 4 to 7: see cinder-balance.ts.
import { it } from "vitest";
import { holdLand } from "./cinder-balance";

it.each(["rimefang", "marches", "cinder"] as const)("%s keeps its promises", (zone) => holdLand(zone), 3_000_000);
