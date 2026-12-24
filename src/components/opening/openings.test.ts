import { describe, expect, it } from "vitest";
import { burst, wall } from "./openings";
import { show } from "./show";

describe("wall", () => {
	it.each([
		["desktop", 1440, 900, false],
		["phone", 390, 844, true],
	])("covers a %s screen once", (_, width, height, phone) => {
		const count = 19;
		const boxes = wall({
			width,
			height,
			phone,
			radius: width * 0.44,
			rise: height * 0.28,
			size: 160,
			angles: Array.from({ length: count }, (_, i) => (i / count) * 6.283),
			widths: Array.from({ length: count }, (_, i) => 0.4 + (i % 4) * 0.3),
		});
		expect(boxes.filter(Boolean)).toHaveLength(count);
		const area = boxes.reduce((sum, b) => sum + (b.w - 1) * (b.h - 1), 0);
		expect(area).toBeCloseTo(width * height, 0);
		for (const b of boxes) {
			expect(Math.abs(b.x) + (b.w - 1) / 2).toBeLessThanOrEqual(
				width / 2 + 0.01,
			);
			expect(Math.abs(b.y) + (b.h - 1) / 2).toBeLessThanOrEqual(
				height / 2 + 0.01,
			);
		}
	});
});

it("launches and settles without a jump in speed", () => {
	expect(burst(0, 0.5, 1)).toBe(0);
	expect(burst(1.5, 0.5, 1)).toBeCloseTo(1);
	const speed = (t: number) =>
		(burst(t + 0.001, 0.5, 1) - burst(t, 0.5, 1)) * 1000;
	expect(speed(0.501) / speed(0.498)).toBeGreaterThan(0.75);
	expect(speed(0.501) / speed(0.498)).toBeLessThan(1.25);
});

it("counts one frame once, and never skips ahead after a slow one", () => {
	Object.assign(show, { time: 0, last: 0 });
	show.clock(1000);
	expect(show.clock(1016)).toBeCloseTo(0.016);
	expect(show.clock(1016)).toBeCloseTo(0.016);
	expect(show.clock(3000)).toBeCloseTo(0.066);
});
