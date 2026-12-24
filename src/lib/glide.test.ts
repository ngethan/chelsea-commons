import { expect, test } from "vitest";
import { glide, wheelDelta } from "./glide";

const FRAME = 1 / 60;

test("a big jump travels at 900 pixels a second, not faster", () => {
	expect(glide(0, -5000, FRAME)).toBeCloseTo(-15);
	expect(glide(0, 5000, FRAME)).toBeCloseTo(15);
});

test("a small move settles within half a second without passing its goal", () => {
	let x = 0;
	for (let i = 0; i < 30; i++) {
		x = glide(x, 40, FRAME);
		expect(x).toBeLessThanOrEqual(40);
	}
	expect(x).toBeCloseTo(40, 0);
});

test("lands exactly on its goal and stays there", () => {
	expect(glide(99.95, 100, FRAME)).toBe(100);
	expect(glide(100, 100, FRAME)).toBe(100);
	expect(glide(12, 80, 0)).toBe(12);
});

test("wheel input respects small movements, caps a fling and reverses immediately", () => {
	expect(wheelDelta(12, 80, 900)).toBe(12);
	expect(wheelDelta(4000, 80, 900)).toBe(220);
	expect(wheelDelta(-4000, -80, 900)).toBe(-220);
	expect(wheelDelta(-12, 80, 900)).toBe(-92);
});
