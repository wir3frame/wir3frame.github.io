// Phase W6's checkpoint in the Hexvale's wilds: one built site of each kind that suits it, checked and fought through.
import { it } from "vitest";
import { holdZone } from "./sites";

it.each([0, 1] as const)(
  "wilds: sites pass the checks, and Quick wins their rooms (half %i)",
  async (half) => {
    await holdZone("wilds", half);
  },
  600_000,
);
