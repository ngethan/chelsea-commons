import { describe, expect, it } from "vitest";
import {
	CUTS,
	type Context,
	NAME,
	POOL,
	SCENES,
	TWELVE,
	hold,
	move,
} from "./score";

const box = (i: number) => ({ x: 40 + i * 20, y: 300, w: 30, h: 60 });

const context = (w: number, h: number): Context => ({
	w,
	h,
	full: h + 40,
	time: 3.2,
	local: SCENES.map(() => 0.4),
	slots: Array.from({ length: TWELVE }, (_, i) => box(i)),
	flips: Array(TWELVE).fill(1),
	ends: Array.from({ length: NAME }, (_, i) => box(i)),
	endFlips: Array(NAME).fill(0),
	reel: 4,
	spin: 0.3,
	turn: 1,
});

const screens = { desktop: context(1440, 900), phone: context(390, 760) };

describe.each(Object.entries(screens))("the cuts on %s", (_, c) => {
	it.each(CUTS.map((_, cut) => cut))(
		"cut %i meets the scenes on both sides",
		(cut) => {
			const ends = [
				[move, 0, cut],
				[move, CUTS[cut], cut + 1],
			] as const;
			for (const [play, s, scene] of ends) {
				for (let i = 0; i < POOL; i++) {
					const moving = play(cut, s, i, c);
					const resting = hold(scene, i, c);
					if (!moving.alpha || !resting.alpha) continue;
					if (moving.w < 0.5 && resting.w < 0.5) continue;
					for (const key of ["x", "y", "w", "h"] as const)
						expect(
							Math.abs(moving[key] - resting[key]),
							`tile ${i} ${key}`,
						).toBeLessThan(1.5);
				}
			}
		},
	);

	it("never loses a tile to a bad number", () => {
		for (let cut = 0; cut < CUTS.length; cut++)
			for (let s = 0; s <= CUTS[cut]; s += 0.05)
				for (let i = 0; i < POOL; i++) {
					const { x, y, w, h, rot } = move(cut, s, i, c);
					expect([x, y, w, h, rot].every(Number.isFinite)).toBe(true);
				}
	});
});
