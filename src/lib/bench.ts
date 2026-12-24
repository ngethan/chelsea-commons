/**
 * A row of parts pressed between two walls, like people on a full bench.
 *
 * Each part wants some width. When there isn't enough, every part pushes on its
 * neighbors until all of them press equally hard, so widths end up in proportion
 * to what each one wants and nobody is left out. The dividers between the parts
 * carry the weight, which is why a push travels down the row instead of
 * reaching everybody at once.
 */
export type Bench = {
	left: number;
	right: number;
	/** The width each part would take if it had the room. */
	wants: number[];
	/** What sits between two parts: its thickness, middle and speed. */
	thick: number[];
	at: number[];
	speed: number[];
};

/** Something moving through the row, which takes the dividers near it along. */
export type Push = { x: number; speed: number; reach: number };

// How hard parts press, for each pixel between the walls.
const STRENGTH = 110;
// Friction against the bench, and between neighbors. Their product is 1, which
// is exactly enough that nothing in the row can bounce.
const DRAG = 12;
const FRICTION = 1 / DRAG;
const GRIP = 26;
const THINNEST = 0.3;
const STEP = 1 / 120;

export function benchOf(
	left: number,
	right: number,
	wants: number[],
	thick: number[],
): Bench {
	const total = wants.reduce((sum, want) => sum + want, 0) || 1;
	const room = right - left - thick.reduce((sum, t) => sum + t, 0);
	const at: number[] = [];
	let x = left;
	for (const [j, t] of thick.entries()) {
		x += (room * wants[j]) / total;
		at.push(x + t / 2);
		x += t;
	}
	return { left, right, wants, thick, at, speed: thick.map(() => 0) };
}

/** Where a part starts and ends. */
export function span(bench: Bench, part: number): [number, number] {
	const { left, right, thick, at } = bench;
	return [
		part ? at[part - 1] + thick[part - 1] / 2 : left,
		part < at.length ? at[part] - thick[part] / 2 : right,
	];
}

/** Moves the row on by some time, with the walls going where they are told. */
export function squeeze(
	bench: Bench,
	seconds: number,
	walls: { left: number; right: number } = bench,
	push?: Push,
) {
	if (seconds <= 0) return;
	const steps = Math.ceil(seconds / STEP);
	const h = seconds / steps;
	const leftSpeed = (walls.left - bench.left) / seconds;
	const rightSpeed = (walls.right - bench.right) / seconds;
	for (let n = 0; n < steps; n++) step(bench, h, leftSpeed, rightSpeed, push);
}

function step(
	bench: Bench,
	h: number,
	leftSpeed: number,
	rightSpeed: number,
	push?: Push,
) {
	const { wants, thick, at, speed } = bench;
	const count = at.length;
	const strength = STRENGTH * (bench.right - bench.left);
	// Solving for all the new speeds together keeps thin, stiff parts steady.
	const above: number[] = [];
	const known: number[] = [];
	let [start, end] = span(bench, 0);
	let width = Math.max(end - start, THINNEST);
	let pressure = strength * Math.max(0, wants[0] / width - 1);
	let tie = pressure && h * (h + FRICTION) * strength * (wants[0] / width ** 2);
	for (let j = 0; j < count; j++) {
		[start, end] = span(bench, j + 1);
		width = Math.max(end - start, THINNEST);
		const want = wants[j + 1];
		const nextPressure = strength * Math.max(0, want / width - 1);
		const nextTie =
			nextPressure && h * (h + FRICTION) * strength * (want / width ** 2);
		const grip = push
			? GRIP * Math.exp(-(((at[j] - push.x) / push.reach) ** 2))
			: 0;
		let own = 1 + h * (DRAG + grip) + tie + nextTie;
		let sum =
			speed[j] + h * (pressure - nextPressure + grip * (push?.speed ?? 0));
		if (j) {
			own -= tie * above[j - 1];
			sum += tie * known[j - 1];
		} else sum += tie * leftSpeed;
		if (j === count - 1) sum += nextTie * rightSpeed;
		above.push(nextTie / own);
		known.push(sum / own);
		pressure = nextPressure;
		tie = nextTie;
	}
	for (let j = count - 1; j >= 0; j--)
		speed[j] = known[j] + (j < count - 1 ? above[j] * speed[j + 1] : 0);

	bench.left += h * leftSpeed;
	bench.right += h * rightSpeed;
	// Nobody passes a neighbor, however hard the push.
	let edge = bench.left;
	for (let j = 0; j < count; j++) {
		const least = edge + THINNEST + thick[j] / 2;
		at[j] = Math.max(at[j] + h * speed[j], least);
		edge = at[j] + thick[j] / 2;
	}
	edge = bench.right;
	for (let j = count - 1; j >= 0; j--) {
		at[j] = Math.min(at[j], edge - THINNEST - thick[j] / 2);
		edge = at[j] - thick[j] / 2;
	}
}
