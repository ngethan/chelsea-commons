import { expect, test } from "vitest";
import { cities, sunAt } from "./sky";

test("the summer sunset travels from New York to San Francisco", () => {
	const [sf, ny] = cities;
	const sunset = new Date("2026-06-22T00:30:00Z");
	expect(Math.abs(sunAt(sunset, ny).elevation)).toBeLessThan(2);
	expect(sunAt(sunset, sf).elevation).toBeGreaterThan(30);
	expect(sunAt(sunset, sf).west).toBeGreaterThan(0);
	expect(sunAt(new Date("2026-06-22T03:45:00Z"), sf).elevation).toBeLessThan(0);
});

test("winter noon is lower than summer noon", () => {
	const ny = cities[1];
	expect(sunAt(new Date("2026-12-21T17:00:00Z"), ny).elevation).toBeCloseTo(
		26,
		0,
	);
	expect(sunAt(new Date("2026-06-21T17:00:00Z"), ny).elevation).toBeCloseTo(
		73,
		0,
	);
});
