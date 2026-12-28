import { cubicBezier } from "motion/react";
import { expect, test } from "vitest";
import { FAR, PLACES } from "./PhotoDepth";

const move = cubicBezier(0.333, 0.142, 0.667, 0.353);

// The page's area on phones, with and without the browser's bars.
test.each([
	[320, 540],
	[375, 553],
	[390, 664],
	[430, 740],
	[390, 844],
])("at %i x %i no photo ever reaches the words or the header", (w, h) => {
	const unit = Math.min(w / 100, 0.0071 * h);
	const em = Math.min(0.104 * w, 0.064 * h);
	const middle = 0.525 * h;
	for (const { id, ratio, wide, from, to } of PLACES)
		for (let t = 0; t <= 1; t += 0.01) {
			const k = move(t);
			const small = FAR * Math.sqrt(ratio);
			const halfWidth = ((small + (wide - small) * k) * unit) / 2;
			const halfHeight = halfWidth / ratio;
			const x = from[0] * em * (1 - k) + (to[0] / 100) * w * k;
			const y = from[1] * em * (1 - k) + (to[1] / 100) * h * k;
			const gap = Math.max(
				Math.abs(x) - halfWidth - 1.88 * em,
				-1.32 * em - (y + halfHeight),
				y - halfHeight - 1.5 * em,
			);
			expect(gap, `photo ${id} at ${t}: words`).toBeGreaterThan(6);
			expect(
				middle + y - halfHeight,
				`photo ${id} at ${t}: header`,
			).toBeGreaterThan(62);
		}
});
