import { it } from "vitest";
import { holdMeetings, holdRooms } from "./lake-fights";

it("can win every room of the dungeons there", () => holdRooms("shallows"), 600_000);
it("meets what its table says it meets", () => holdMeetings("shallows"), 600_000);
