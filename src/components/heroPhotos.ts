// WebP id, description, width in the ring, the part of the photo shown there
// (left, top, right and bottom, as shares), and the day of the event. They run
// from the oldest event to the latest, which is also the way round the ring.
// Neighbors differ in size: that is where the contrast comes from.
export const photos = [
	[
		11,
		"Dinner with Menlo Ventures and Rho",
		0.42,
		[0, 0.3, 0.5, 1],
		"2026-06-02",
	],
	[9, "Dinner with Cory Levy", 0.85, [0.04, 0.2, 0.96, 0.66], "2026-06-03"],
	[1, "Poker night with Pareto", 1.0, [0.1, 0.07, 1, 0.61], "2026-06-16"],
	[26, "Dinner with M13", 0.45, [0.05, 0.4, 1, 0.95], "2026-06-23"],
	[29, "Dinner with Lerer Hippeau", 0.72, [0, 0.28, 1, 0.75], "2026-07-01"],
	[2, "Dinner by candlelight", 0.38, [0, 0.55, 0.5, 1], "2026-07-08"],
	[5, "Friends at dinner", 0.95, [0, 0.46, 1, 0.86], "2026-07-08"],
	[7, "Talking across the table", 0.48, [0.3, 0.35, 1, 0.85], "2026-07-08"],
	[
		33,
		"The cohort on a Manhattan rooftop at sunset",
		1.25,
		[0.04, 0.12, 0.96, 0.85],
		"2026-07-14",
	],
	[16, "Rooftop mixer", 0.5, [0, 0.38, 1, 0.72], "2026-07-14"],
	[15, "Friends on the rooftop", 1.0, [0.05, 0.2, 1, 0.78], "2026-07-14"],
	[
		13,
		"Sidewalk dinner with Soxton",
		0.42,
		[0.22, 0.28, 0.95, 0.95],
		"2026-07-15",
	],
	[
		32,
		"The team at the Builders Cup hackathon",
		1.15,
		[0.13, 0, 0.93, 0.92],
		"2026-07-18",
	],
	[19, "Builders Cup team", 0.5, [0.1, 0.3, 0.9, 0.9], "2026-07-18"],
	[14, "Making pasta", 0.42, [0.6, 0.08, 1, 0.72], "2026-08-03"],
	[28, "Dinner with Stripe", 0.95, [0, 0.1, 1, 0.95], "2026-08-04"],
	[
		27,
		"A full room at the Harvey office",
		0.7,
		[0, 0.27, 1, 0.92],
		"2026-08-06",
	],
	[34, "By the Statue of Liberty", 0.36, [0.3, 0, 0.78, 0.92], "2026-08-07"],
	[10, "Boat party", 1.25, [0, 0.08, 1, 0.92], "2026-08-07"],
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
