// One turn of the photo ring is one day. `turn` is in whole turns, from the
// start of a morning, and may be negative or past 1.

/** The turn the opening settles on: the sky is lit up and the windows are on. */
export const DUSK_TURN = 0.37;

const smooth = (from: number, to: number, value: number) => {
	const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
	return t * t * (3 - 2 * t);
};

/** How much of the dusk painting covers the day, and the night covers the dusk. */
export function lightAt(turn: number) {
	const time = turn - Math.floor(turn);
	return {
		dusk: smooth(0.16, 0.3, time) * (1 - smooth(0.88, 0.98, time)),
		night: smooth(0.44, 0.56, time) * (1 - smooth(0.76, 0.86, time)),
	};
}
