// Pixels a second. A hard flick never throws the photos faster than this.
const TOP_SPEED = 900;
// Seconds. About three of these after the page stops, the photos have too.
export const SETTLE = 0.11;

/** Moves `x` toward `goal` for one frame: close behind, never fast, never past it. */
export function glide(
	x: number,
	goal: number,
	seconds: number,
	topSpeed = TOP_SPEED,
) {
	const most = topSpeed * seconds;
	const move = (goal - x) * (1 - Math.exp(-seconds / SETTLE));
	const next = x + Math.max(-most, Math.min(most, move));
	return Math.abs(goal - next) < 0.1 ? goal : next;
}
