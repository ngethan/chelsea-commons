import { describe, expect, it } from "vitest";
import { type Bench, benchOf, span, squeeze } from "./bench";

const widths = (bench: Bench) =>
	bench.wants.map((_, i) => {
		const [start, end] = span(bench, i);
		return end - start;
	});
const row = () => benchOf(0, 1000, Array(20).fill(100), Array(19).fill(0));

describe("a full bench", () => {
	it("gives everyone room in proportion to what they want", () => {
		const bench = row();
		bench.wants[4] = 600;
		squeeze(bench, 6);
		expect(widths(bench)[4]).toBeCloseTo(240, 0);
		expect(widths(bench)[19]).toBeCloseTo(40, 0);
		expect(widths(bench).reduce((a, b) => a + b)).toBeCloseTo(1000, 6);
	});

	it("reaches the neighbors before the far end", () => {
		const bench = row();
		bench.wants[4] = 600;
		squeeze(bench, 0.1);
		expect(50 - widths(bench)[5]).toBeGreaterThan(5);
		expect(Math.abs(50 - widths(bench)[19])).toBeLessThan(0.5);
	});

	it("never bounces", () => {
		const bench = row();
		bench.wants[4] = 600;
		let widest = 0;
		for (let t = 0; t < 6; t += 1 / 60) {
			squeeze(bench, 1 / 60);
			widest = Math.max(widest, widths(bench)[4]);
		}
		expect(widest).toBeLessThan(241);
	});

	it("keeps the order through a violent push", () => {
		const bench = row();
		for (let t = 0; t < 1; t += 1 / 60) {
			squeeze(bench, 1 / 60, bench, { x: t * 1000, speed: 9000, reach: 90 });
			expect(Math.min(...widths(bench))).toBeGreaterThan(0);
		}
	});

	it("spreads a packed row until every gap is back in place", () => {
		// Nine items of 50 with gaps of 60, pressed together, a pixel from each wall.
		const items = Array(9).fill(50);
		const bench = benchOf(0, 932, [1.5, ...Array(8).fill(90), 1.5], items);
		bench.at = items.map((_, i) => 241 + 25 + i * 50);
		squeeze(bench, 3);
		for (const [i, width] of widths(bench).slice(1, 9).entries())
			expect(width, `gap ${i}`).toBeCloseTo(60, 0);
	});

	it("leaves a part alone when it has all the room it wants", () => {
		const bench = benchOf(0, 1000, [0, 300, 0], [0, 0]);
		bench.at = [350, 650];
		squeeze(bench, 2);
		expect(span(bench, 1)).toEqual([350, 650]);
	});
});
