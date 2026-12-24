/** Where the opening holds one photo, relative to its place in the ring. */
export type Shot = {
	/** Radians still to turn. */
	turn: number;
	/** Stretches the ring. */
	spread: number;
	/** The box in the middle of the screen that it starts from. */
	box: { w: number; h: number };
	/** 0 is in the box, 1 is in the ring. */
	free: number;
	/** The one on top. */
	first: boolean;
};

/**
 * The opening that is playing, if any. The ring reads it on every frame, so
 * both follow one clock.
 */
export const show = {
	shot: null as ((i: number, t: number) => Shot) | null,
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
