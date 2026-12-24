// One square per frame, with a color sampled from its print.
export const prints = [
	[32, "c9a541"],
	[14, "d3895b"],
	[27, "a0745f"],
	[10, "57a0bb"],
	[7, "f39852"],
	[15, "bf875c"],
	[16, "dec28e"],
	[19, "caa260"],
	[28, "f4ae64"],
	[34, "e8bd87"],
	[11, "c66639"],
	[13, "c9a77c"],
	[1, "7770e2"],
	[2, "f8b450"],
	[33, "ba7974"],
	[5, "ecab7b"],
	[26, "f2e988"],
	[9, "ebcea1"],
	[29, "c79d7b"],
] as const;

const tau = 2 * Math.PI;
export function ease(value: number, start: number, end: number) {
	const t = Math.max(0, Math.min(1, (value - start) / (end - start)));
	return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number) {
	return a + (b - a) * t;
}
function pose(x: number, y: number, size: number, angle: number) {
	return { x, y, size, angle };
}
function blend(
	a: ReturnType<typeof pose>,
	b: ReturnType<typeof pose>,
	t: number,
) {
	return pose(
		mix(a.x, b.x, t),
		mix(a.y, b.y, t),
		mix(a.size, b.size, t),
		mix(a.angle, b.angle, t),
	);
}

// All positions are relative to the lens center. Progress is in screen heights.
export function frame(
	i: number,
	p: number,
	w: number,
	h: number,
	turn: number,
) {
	const phone = w / h < 0.85;
	const unit = Math.min(w, h);
	const extra = i >= 12;
	const a = (i * tau) / 12 + turn;
	const depth = (1 + Math.sin(3 * a + 0.5)) / 2;
	const r = 1 + 0.06 * Math.cos(5 * a);
	const orbit = pose(
		Math.sin(a) * w * (phone ? 0.59 : 0.45 + 0.12 * Math.cos(a) ** 2) * r,
		-Math.cos(a) * h * (phone ? 0.29 : 0.41) * (phone ? 1 : r),
		unit * (phone ? 0.17 + depth * 0.145 : 0.12 + depth * 0.145),
		23 * Math.sin(2 * a + 0.3) - 7 * Math.cos(a),
	);
	// Keep the rotating corners out of the nav and the two city clocks.
	const edge = Math.abs(orbit.x) / w;
	const safeY =
		h * 0.5 - orbit.size * 0.66 - (phone ? 74 : 90 * ease(edge, 0.17, 0.34));
	orbit.y =
		Math.sign(orbit.y) * Math.min(Math.abs(orbit.y), Math.max(h * 0.16, safeY));
	// Leave a clear aperture for the three lines of type at every angle.
	const type = Math.min(
		w * (phone ? 0.184 : 0.115),
		h * (phone ? 0.114 : 0.17),
	);
	const clearance = Math.max(
		Math.abs(orbit.x) - 1.95 * type,
		Math.abs(orbit.y) - 1.45 * type,
	);
	orbit.size = Math.min(orbit.size, Math.max(unit * 0.07, clearance * 1.5));
	if (p === 0) return extra ? pose(0, 0, 0, 0) : orbit;
	const close = ease(p, 0.03, 0.69);
	const b = a + close * 1.3 + ease(p, 0.59, 1.1) + ease(p, 3.97, 4.73);
	const dots = pose(
		Math.sin(b) * unit * 0.145,
		-Math.cos(b) * unit * 0.145,
		unit * (0.046 + 0.013 * Math.cos(b)),
		0,
	);
	const f0 = blend(orbit, dots, close);
	const spin = -0.7 * Math.sin(close * Math.PI);
	let f = pose(
		f0.x * Math.cos(spin) - f0.y * Math.sin(spin),
		f0.x * Math.sin(spin) + f0.y * Math.cos(spin),
		f0.size,
		f0.angle + spin * 60,
	);
	// A low axle lets the near prints pass right over the lens.
	const sweep = ease(p, 0.77, 2.22);
	const wheelAngle = ((i - 3) * tau) / 12 + 3.28 * sweep;
	const near = (Math.cos(wheelAngle) + 1) / 2;
	const wheel = pose(
		Math.sin(wheelAngle) * unit * (phone ? 1.58 : 1.38),
		h * 0.09 + (1 - Math.cos(wheelAngle)) * unit * 0.96,
		unit *
			(0.23 + (phone ? 0.72 : 0.55) * near ** 6) *
			(1 + 0.17 * Math.sin(sweep * tau * 2)),
		57.3 * Math.sin(wheelAngle) + 12 * Math.sin(i * 23),
	);
	f = blend(f, wheel, ease(p, 0.77, 1.18));
	const columns = phone ? 4 : 5;
	const rows = Math.ceil(prints.length / columns);
	const cell = Math.min(w / columns, h / rows) * 0.96;
	const row = Math.floor(i / columns);
	const count = Math.min(columns, prints.length - row * columns);
	const grid = pose(
		((i % columns) - (count - 1) / 2) * cell,
		(row - (rows - 1) / 2) * cell,
		cell * 0.96,
		0,
	);
	const unfold = ease(p, 1.94, 2.56);
	if (extra) f = pose(0, 0, 0, -55);
	f = blend(f, grid, unfold);
	const fold = ease(p, 2.94, 3.63);
	const c = (i * tau) / prints.length + fold * 2 + 0.8 * ease(p, 3.38, 4.18);
	const ring = pose(
		unit * (0.31 * Math.sin(c) + 0.12 * Math.cos(c)),
		unit * 0.34 * Math.cos(c),
		unit * (0.145 + 0.05 * Math.cos(c)),
		35 * Math.sin(c * 2),
	);
	f = blend(f, ring, fold);
	const gather = ease(p, 3.68, 4.18);
	f = blend(f, extra ? pose(0, 0, 0, 0) : dots, gather);
	const scatter = ease(p, 4.25, 4.97);
	const drift = 1 + 0.14 * ease(p, 4.9, 5.7);
	const field = pose(
		Math.sin(a) * w * (phone ? 0.63 : 0.4) * r * drift,
		-Math.cos(a) * h * 0.36 * r * drift,
		unit * (phone ? 0.18 + depth * 0.15 : 0.1 + depth * 0.17),
		0,
	);
	if (!extra) f = blend(f, field, scatter);
	return f;
}
