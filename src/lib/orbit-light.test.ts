import { describe, expect, it } from "vitest";
import { DUSK_TURN, lightAt } from "./orbit-light";

describe("lightAt", () => {
	it("goes from day to dusk to night and back in one turn", () => {
		expect(lightAt(0.1)).toEqual({ dusk: 0, night: 0 });
		expect(lightAt(DUSK_TURN)).toEqual({ dusk: 1, night: 0 });
		expect(lightAt(0.65)).toEqual({ dusk: 1, night: 1 });
		expect(lightAt(1)).toEqual({ dusk: 0, night: 0 });
	});

	it("reads the same time when the ring is spun backwards", () => {
		expect(lightAt(-0.35).night).toBeCloseTo(1);
		expect(lightAt(-0.9)).toEqual({ dusk: 0, night: 0 });
	});
});
