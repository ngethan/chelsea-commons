// WebP id, description, width in the ring, and the part of the photo shown
// there (left, top, right and bottom, as shares). They run from the oldest event
// to the latest, which is also the way round the ring.
// Neighbors differ in size: that is where the contrast comes from.
export const photos = [
	[11, "Dinner with Menlo Ventures and Rho", 0.6, [0, 0.3, 0.5, 1]],
	[9, "Dinner with Cory Levy", 0.95, [0.04, 0.2, 0.96, 0.66]],
	[1, "Poker night with Pareto", 0.9, [0.1, 0.07, 1, 0.61]],
	[29, "Dinner with Lerer Hippeau", 0.95, [0, 0.28, 1, 0.75]],
	[5, "Friends at dinner", 0.88, [0, 0.46, 1, 0.86]],
	[
		33,
		"The cohort on a Manhattan rooftop at sunset",
		1.12,
		[0.04, 0.12, 0.96, 0.85],
	],
	[32, "The team at the Builders Cup hackathon", 1.15, [0.13, 0, 0.93, 0.92]],
	[19, "Builders Cup team", 0.7, [0.1, 0.3, 0.9, 0.9]],
	[28, "Dinner with Stripe", 0.95, [0, 0.1, 1, 0.95]],
	[27, "A full room at the Harvey office", 0.95, [0, 0.27, 1, 0.92]],
	[34, "By the Statue of Liberty", 0.56, [0.3, 0, 0.78, 0.92]],
	[10, "Boat party", 1.25, [0, 0.08, 1, 0.92]],
] as const;

/**
 * Fills a box with a photo's crop, from the crop's middle. Returns the scale,
 * and the corner of what shows in the photo's own pixels.
 */
export function fill(
	[l, t, r, b]: readonly [number, number, number, number],
	photo: { w: number; h: number },
	box: { w: number; h: number },
) {
	const scale = Math.max(
		box.w / ((r - l) * photo.w),
		box.h / ((b - t) * photo.h),
	);
	return {
		scale,
		left: ((l + r) * photo.w - box.w / scale) / 2,
		top: ((t + b) * photo.h - box.h / scale) / 2,
	};
}
