import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { photos } from "../heroPhotos";
import { PHONE } from "../phone";
import { CYCLE, SPOT, STAGE, cycleLength, cycleSources, turnAt } from "./cycle";
import { NEAREST } from "./depth";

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
	// They share a middle, so together they cover the widest at each height.
	let area = 0;
	for (let y = 0.5; y < STAGE.h / 2; y++)
		area += 2 * Math.max(...CYCLE.map(({ w, h }) => (y < h / 2 ? w : 0)), 0);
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

test("every photo in the cycle is also in the ring", () => {
	const ring: number[] = photos.map(([id]) => id);
	expect(CYCLE.filter(({ id }) => !ring.includes(id))).toEqual([]);
});

test("on a phone the cycle ends on the hero's nearest photo, and every file is there", () => {
	const sources = cycleSources(true);
	expect(sources.at(-1)).toBe(`/orbit/phone/${NEAREST}.webp`);
	expect(sources.filter((src) => !existsSync(`public${src}`))).toEqual([]);
});

test("the stylesheet switches to the phone's hero where the script does", () => {
	expect(readFileSync("src/rebrand/rebrand.css", "utf8")).toContain(
		`@custom-variant phone (@media ${PHONE});`,
	);
});
