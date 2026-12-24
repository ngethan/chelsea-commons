import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import city from "./skyline.json";

const buildings = city.lots.flatMap((lot) =>
	lot.buildings.map((building) => ({
		...building,
		lot,
		name: `${building.photo} at ${lot.x}`,
		cut: city.photos[building.photo as keyof typeof city.photos],
	})),
);

describe("the skyline", () => {
	it("leaves at least 4 units between lots", () => {
		const gaps = city.lots
			.slice(1)
			.map((lot, i) => lot.x - city.lots[i].x - city.lots[i].w);
		expect(gaps.every((gap) => gap >= 4)).toBe(true);
	});

	it.each(buildings)("$name fits its lot and its photo", (b) => {
		expect(existsSync(`public/skyline/${b.photo}.webp`)).toBe(true);
		let floor = 0;
		for (const [left, right, top] of b.tiers) {
			expect(left).toBeGreaterThanOrEqual(0);
			expect(right).toBeLessThanOrEqual(b.lot.w);
			expect(b.at + right).toBeLessThanOrEqual(b.cut.w);
			expect(top).toBeGreaterThan(floor);
			expect(top).toBeLessThanOrEqual(b.cut.h);
			floor = top;
		}
	});

	// On a wide screen the headline covers 392 to 1048, from 296 units up.
	it.each(buildings.filter(({ lot }) => lot.x + lot.w > 385 && lot.x < 1055))(
		"$name stays under the headline",
		(b) => {
			expect(Math.max(...b.tiers.map(([, , top]) => top))).toBeLessThan(270);
		},
	);
});
