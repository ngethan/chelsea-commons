// Pixels a second. A hard flick never throws the photos faster than this.
const TOP_SPEED = 900;
// Seconds. About three of these after the page stops, the photos have too.
const SETTLE = 0.11;

/** Moves `x` toward `goal` for one frame: close behind, never fast, never past it. */
export function glide(x: number, goal: number, seconds: number) {
	const most = TOP_SPEED * seconds;
	const move = (goal - x) * (1 - Math.exp(-seconds / SETTLE));
	const next = x + Math.max(-most, Math.min(most, move));
	return Math.abs(goal - next) < 0.1 ? goal : next;
}

// Limit queued travel to a third of a screen. Reversing cancels the old direction.
export function wheelDelta(delta: number, pending: number, height: number) {
	const goal = delta + (pending * delta > 0 ? pending : 0);
	const limit = height / 3;
	return Math.max(-limit, Math.min(limit, goal)) - pending;
}
