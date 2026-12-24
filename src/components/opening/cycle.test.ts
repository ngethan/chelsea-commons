import { expect, test } from "vitest";
import { getDisplayEvents } from "../../lib/lumaEvents";
import { photos } from "../heroPhotos";
import { CYCLE, SPOT, STAGE, cycleLength, turnAt } from "./cycle";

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

test("everything that changes stays under the flashing-area limit", () => {
	// One pixel at a time, with a 13px date 7px under each photo's left edge.
	const DATE = { w: 44, top: 7, h: 13 };
	let area = 0;
	for (let y = -STAGE.h / 2; y < STAGE.h; y++)
		for (let x = -STAGE.w / 2; x < STAGE.w / 2; x++)
			if (
				CYCLE.some(({ w, h }) => {
					const under = y - h / 2 - DATE.top;
					return (
						(x >= -w / 2 && x < w / 2 && y >= -h / 2 && y < h / 2) ||
						(x >= -w / 2 && x < DATE.w - w / 2 && under >= 0 && under < DATE.h)
					);
				})
			)
				area++;
	expect(area).toBeLessThan((341 * 256) / 4);
});

test("each cut changes the shape, and the last photo is the largest", () => {
	const shapes = CYCLE.map(({ w, h }) => w / h);
	for (const [n, shape] of shapes.entries())
		if (n)
			expect(Math.abs(Math.log(shape / shapes[n - 1]))).toBeGreaterThan(0.3);
	const areas = CYCLE.map(({ w, h }) => w * h);
	expect(Math.max(...areas)).toBe(SPOT.w * SPOT.h);
	expect(areas.at(-1)).toBe(SPOT.w * SPOT.h);
});

test("the cycle and the ring both run from the oldest event to the latest", () => {
	const days = photos.map((photo) => photo[4] as string);
	expect(days).toEqual([...days].sort());
	const cycle = CYCLE.map(({ id }) => photos.find((p) => p[0] === id)?.[4]);
	expect(cycle).toEqual([...cycle].sort());
	expect(CYCLE.at(-1)?.id).toBe(photos.at(-1)?.[0]);
});

test("every photo's day is the day of a real event", () => {
	const real = getDisplayEvents().map((event) => event.date);
	expect(photos.filter((photo) => !real.includes(photo[4]))).toEqual([]);
});

test("every photo in the cycle is also in the ring", () => {
	const ring: number[] = photos.map(([id]) => id);
	expect(CYCLE.filter(({ id }) => !ring.includes(id))).toEqual([]);
});
