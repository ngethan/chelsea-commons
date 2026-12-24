import { expect, test } from "vitest";
import { photos } from "../heroPhotos";
import { CYCLE, SPOT, cycleLength, turnAt } from "./cycle";

/** How many 60 Hz frames each photo is up, with screens a little off beat. */
function framesUp(count: number, wobble = 0) {
	const up = Array(count).fill(0);
	for (let n = 0; n / 60 < cycleLength(count) - 0.001; n++)
		up[turnAt(n / 60 + (n % 2 ? wobble : -wobble), count)]++;
	return up;
}

test("each photo is up for longer than the one before", () => {
	const up = framesUp(CYCLE.length);
	const turns = up.slice(0, -1);
	for (const [n, turn] of turns.entries())
		if (n) expect(turn).toBeGreaterThan(turns[n - 1]);
	expect(framesUp(CYCLE.length, 0.004)).toEqual(up);
});

test("fewer photos make a shorter cycle that still ends on the last", () => {
	expect(cycleLength(5)).toBeLessThan(cycleLength(CYCLE.length));
	expect(turnAt(cycleLength(5), 5)).toBe(4);
	expect(framesUp(5)[0]).toBe(framesUp(CYCLE.length)[0]);
	expect(framesUp(5)[3]).toBe(framesUp(CYCLE.length)[9]);
});

test("the spot stays under the flashing-area limit", () => {
	expect(SPOT.w * SPOT.h).toBeLessThan((341 * 256) / 4);
});

test("every photo in the cycle is also in the ring", () => {
	const ring: number[] = photos.map(([id]) => id);
	expect(CYCLE.filter((id) => !ring.includes(id))).toEqual([]);
});
