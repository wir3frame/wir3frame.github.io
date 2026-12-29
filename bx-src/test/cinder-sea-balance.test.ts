// Balance, the sea and its islands: see cinder-balance.ts.
import { it } from "vitest";
import { holdLand, holdSites } from "./cinder-balance";

it.each(["isles", "gulf", "deep"] as const)("%s keeps its promises", (zone) => holdLand(zone), 3_000_000);
it("the pirates' hold can be won", () => holdSites("isles"), 600_000);
