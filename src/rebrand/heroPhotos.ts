// WebP id, description, width in the ring, and the part of the photo shown
// there (left, top, right and bottom, as shares). Five strong photos are large,
// with a small, a medium and a small one between each pair.
export const photos = [
	[10, "Boat party", 1.25, [0, 0.08, 1, 0.92]],
	[7, "Talking across the table", 0.48, [0.12, 0.26, 1, 0.89]],
	[27, "Pizza and board games at Harvey", 0.75, [0, 0.27, 1, 0.92]],
	[11, "Dinner by the wine shelves", 0.4, [0, 0.3, 0.5, 1]],
	[15, "Friends on the rooftop", 1.2, [0.05, 0.2, 1, 0.78]],
	[14, "Making pasta", 0.42, [0.6, 0.08, 1, 0.72]],
	[9, "Dinner with Cory Levy", 0.9, [0.04, 0.2, 0.96, 0.66]],
	[34, "By the Statue of Liberty", 0.36, [0.3, 0, 0.78, 0.92]],
	[32, "Builders Cup", 1.05, [0.13, 0, 0.93, 0.92]],
	[2, "Dinner by candlelight", 0.38, [0, 0.55, 0.5, 1]],
	[28, "Stripe dinner", 0.8, [0, 0.1, 1, 0.95]],
	[16, "Rooftop mixer", 0.62, [0, 0.38, 1, 0.72]],
	[1, "Poker night", 0.98, [0.1, 0.07, 1, 0.61]],
	[13, "Sidewalk dinner", 0.42, [0.22, 0.28, 0.95, 0.95]],
	[5, "Friends at dinner", 0.8, [0, 0.46, 1, 0.86]],
	[26, "Dinner with M13", 0.5, [0.05, 0.4, 1, 0.95]],
	[33, "Rooftop social", 1.25, [0.04, 0.12, 0.96, 0.85]],
	[29, "Dinner with Lerer Hippeau", 0.55, [0, 0.28, 1, 0.75]],
	[19, "Builders Cup team", 0.6, [0.1, 0.3, 0.9, 0.9]],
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
