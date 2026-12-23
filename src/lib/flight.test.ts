import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { FAR, fly, glide, hang } from "./flight";
import { photos } from "./flight-photos";

const screens = [
	["wide", { width: 1440, height: 900, clearX: 246, clearY: 135 }],
	["wide", { width: 1024, height: 768, clearX: 182, clearY: 118 }],
	["wide", { width: 1920, height: 1080, clearX: 318, clearY: 156 }],
	["tall", { width: 390, height: 844, clearX: 164, clearY: 90 }],
	["tall", { width: 360, height: 640, clearX: 152, clearY: 86 }],
	["tall", { width: 768, height: 1024, clearX: 146, clearY: 100 }],
] as const;

it("keeps every photo off the words, flying, opening out and at rest", () => {
	const touching = new Set<string>();
	for (const [shape, view] of screens) {
		for (const { id, ratio, [shape]: route } of photos) {
			const to = hang(route[1], ratio, view);
			for (let distance = 0.2; distance <= FAR; distance += 0.1) {
				const from = fly(route[0], ratio, distance, view);
				for (let t = 0; t <= 1; t += 0.05) {
					const mix = (a: number, b: number) => a + (b - a) * t;
					const beside =
						Math.abs(mix(from.x, to.x)) - mix(from.width, to.width) / 2;
					const beyond =
						Math.abs(mix(from.y, to.y)) - mix(from.height, to.height) / 2;
					if (beside < view.clearX - 10 && beyond < view.clearY - 10)
						touching.add(`${id} at ${view.width}, ${t < 0.5 ? "fly" : "hang"}`);
				}
			}
		}
	}
	expect([...touching]).toEqual([]);
});

it("has flown every photo off the screen before it starts again", () => {
	const left = [];
	for (const [shape, view] of screens) {
		for (const { id, ratio, [shape]: route } of photos) {
			const box = fly(route[0], ratio, 0.2, view);
			if (
				Math.abs(box.x) - box.width / 2 < view.width / 2 &&
				Math.abs(box.y) - box.height / 2 < view.height / 2
			)
				left.push(`${id} at ${view.width}`);
		}
	}
	expect(left).toEqual([]);
});

it("has a file for every photo", () => {
	for (const { id } of photos)
		expect(existsSync(`public/orbit/${id}.webp`), `${id}`).toBe(true);
});

it("reaches the scroll position without passing it or its speed limit", () => {
	let at = { value: 0, velocity: 0 };
	for (let i = 0; i < 300; i++) {
		const next = glide(at.value, 3000, at.velocity, 1000, 1 / 60);
		expect(next.value - at.value).toBeLessThanOrEqual(1000 / 60 + 0.001);
		expect(next.value).toBeLessThanOrEqual(3000.001);
		at = next;
	}
	expect(at.value).toBeCloseTo(3000, 0);
});
