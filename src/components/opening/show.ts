/** What the ring of photos tells an opening about itself, in pixels. */
export type Ring = {
	width: number;
	height: number;
	phone: boolean;
	/** The ring's reach, and the width of a photo that is 1 wide. */
	radius: number;
	rise: number;
	size: number;
	/** Each photo's angle now, and its width. */
	angles: number[];
	widths: readonly number[];
};

/** Where an opening holds one photo, relative to its place in the ring. */
export type Shot = {
	/** Radians still to turn. */
	turn?: number;
	/** Stretches the ring, and the photos in it. */
	spread?: number;
	grow?: number;
	/** A box it starts from, measured from the middle of the screen. */
	box?: { x: number; y: number; w: number; h: number };
	/** 0 is in the box, 1 is in the ring. */
	free?: number;
	/** How much of the box's height is uncovered. */
	open?: number;
};

/**
 * The opening that is playing, if any. The ring reads it on every frame, so
 * both follow one clock.
 */
export const show = {
	shot: null as ((i: number, t: number, ring: Ring) => Shot) | null,
	skipped: false,
	time: 0,
	last: 0,
	/** Advances once per frame, however many ask. A slow frame never skips ahead. */
	clock(now: number) {
		if (now > this.last) {
			if (this.last) this.time += Math.min((now - this.last) / 1000, 0.05);
			this.last = now;
		}
		return this.time;
	},
};
