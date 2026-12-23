/**
 * The film's score: where every photo is, in every scene and at every moment of
 * every cut. Pure functions of the context, so a cut can be played backwards
 * and tested without a browser.
 *
 * One idea runs through it: the photos are the company in "Ambition loves
 * company". They land as its letters, swing out into a loose ring, open into a
 * great wheel, and at the end land again as the name.
 */
import { PHOTOS, type Rgb } from "./photos";

export const SCENES = ["hero", "ring", "wheel", "partners", "end"] as const;

/** Seconds each cut takes, from scene k to k + 1. */
export const CUTS = [1.6, 1.4, 1, 2.05];
export const JUMP = 0.8;

/** Letters in "loves company", and photos in the ring. */
export const TWELVE = 12;
/** Letters in "Chelsea Commons". */
export const NAME = 14;
/** The empty frame, last on the wheel, waiting for the visitor. */
export const BLANK = PHOTOS.length;
export const POOL = PHOTOS.length + 1;
const TAU = Math.PI * 2;

const WHITE: Rgb = [1, 1, 1];
const BLACK: Rgb = [0, 0, 0];
const EMPTY: Rgb = [0.93, 0.93, 0.93];

export type Tile = {
	x: number;
	y: number;
	w: number;
	h: number;
	/** Radians. */
	rot: number;
	/** The photo it shows, or a flat color if there is none. */
	photo: number | null;
	color: Rgb;
	alpha: number;
	z: number;
};

export type Box = { x: number; y: number; w: number; h: number };

export type Context = {
	w: number;
	h: number;
	/** Canvas height, taller than `h` while a phone's toolbar is showing. */
	full: number;
	time: number;
	/** Scroll progress inside each scene, 0 to 1. */
	local: number[];
	/** The letters of "loves company", and how far each has opened into a photo. */
	slots: Box[];
	flips: number[];
	/** The letters of the closing "Chelsea Commons". */
	ends: Box[];
	endFlips: number[];
	/** Photos turned past on the wheel by scrolling. */
	reel: number;
	/** What the visitor's hand has added to the ring and the wheel. */
	spin: number;
	turn: number;
};

export type Ground = { base: Rgb; iris?: { color: Rgb; r: number } };

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const inCubic = (t: number) => clamp(t) ** 3;
const outCubic = (t: number) => 1 - (1 - clamp(t)) ** 3;
export const outExpo = (t: number) =>
	t >= 1 ? 1 : 1 - 2 ** (-10 * clamp(t)) * (1 - clamp(t));
const inOut = (t: number, p: number) => {
	const c = clamp(t);
	return c < 0.5 ? 2 ** (p - 1) * c ** p : 1 - (2 - 2 * c) ** p / 2;
};
const wrap = (v: number, n: number) => ((((v + n / 2) % n) + n) % n) - n / 2;

const isWide = (c: { w: number; h: number }) => c.w > c.h;
export const irisFull = (c: Context) => Math.hypot(c.w, c.full) * 0.56;

const tile = (i: number, over: Partial<Tile>): Tile => ({
	x: 0,
	y: 0,
	w: 0,
	h: 0,
	rot: 0,
	photo: i === BLANK ? null : i,
	color: i === BLANK ? EMPTY : PHOTOS[i].rgb,
	alpha: 1,
	z: 0,
	...over,
});

const hidden = (c: Context, i: number) =>
	tile(i, { x: c.w / 2, y: c.h / 2, alpha: 0 });

/** A photo's own shape, without letting a panorama or a tall crop dominate. */
const shaped = (i: number, side: number) => {
	const ratio = i === BLANK ? 1 : clamp(PHOTOS[i].ratio, 0.8, 1.3);
	return { w: side * Math.sqrt(ratio), h: side / Math.sqrt(ratio) };
};

/* --------------------------------------------------------------- letters */

/** A letter's photo, opening out of the letter it stands in for. */
function inLetter(i: number, slot: Box, flip: number): Tile {
	const open = outCubic(flip);
	return tile(i, {
		...slot,
		w: slot.w * lerp(0.5, 1, open),
		h: slot.h * lerp(0.5, 1, open),
		alpha: open > 0 ? 1 : 0,
		z: i,
	});
}

/** Photos sweep in along the wheel's arc and land in the letters' places. */
function sweep(i: number, s: number, slot: Box, c: Context): Tile {
	const m = outExpo(s / SWEEP);
	const pivot = { x: c.w / 2, y: c.h * 1.7 };
	const radius = Math.hypot(slot.x - pivot.x, slot.y - pivot.y);
	const rest = Math.atan2(slot.x - pivot.x, pivot.y - slot.y);
	const swing = (1 - m) * (isWide(c) ? 1.25 : 0.95);
	const size = shaped(i, Math.max(c.w, c.h) * 0.2);
	return tile(i, {
		x: pivot.x + Math.sin(rest + swing) * radius,
		y: pivot.y - Math.cos(rest + swing) * radius,
		w: lerp(size.w, slot.w, m),
		h: lerp(size.h, slot.h, m),
		rot: swing,
		alpha: s > 0 ? 1 : 0,
		z: i,
	});
}
const SWEEP = 0.62;

const hero = (i: number, c: Context): Tile =>
	i < TWELVE ? inLetter(i, c.slots[i], c.flips[i]) : hidden(c, i);

export const OPENING = { hold: 0.5, gap: 0.05, letters: 1.86, beat: 0.058 };
export const OPENING_END = OPENING.letters + OPENING.beat * TWELVE + 0.1;

export function opening(i: number, t: number, c: Context): Tile {
	if (i >= TWELVE || t >= OPENING.letters + OPENING.beat * i) return hero(i, c);
	return sweep(i, t - OPENING.hold - OPENING.gap * i, c.slots[i], c);
}

const end = (i: number, c: Context): Tile =>
	i < NAME ? inLetter(i, c.ends[i], c.endFlips[i]) : hidden(c, i);

export const CLOSING = { hold: 0.18, gap: 0.036, letters: 1.34, beat: 0.045 };

function partnersToEnd(i: number, s: number, c: Context): Tile {
	if (i >= NAME) return hidden(c, i);
	if (s >= CLOSING.letters + CLOSING.beat * i) return end(i, c);
	return sweep(i, s - CLOSING.hold - CLOSING.gap * i, c.ends[i], c);
}

/* ------------------------------------------------------------------ ring */

/** Each photo's size, distance from the middle and nudge along the ring. Very
 * different sizes, a few overlaps and a few gaps keep it loose. */
export const RING: [size: number, reach: number, nudge: number][] = [
	[0.155, 1, 0],
	[0.096, 1.04, 0.14],
	[0.06, 0.94, 0.08],
	[0.118, 1.02, 0.1],
	[0.15, 1, 0.06],
	[0.096, 1.02, 0.02],
	[0.062, 1.1, -0.04],
	[0.118, 1, -0.12],
	[0.152, 1, -0.04],
	[0.098, 1.02, 0.04],
	[0.062, 1, 0.02],
	[0.12, 0.98, 0.1],
];

const ringAngle = (i: number, c: Context) =>
	(i / TWELVE - 0.25) * TAU +
	RING[i][2] +
	c.time * 0.03 +
	c.local[1] * 0.45 +
	c.spin;

const ringReach = (c: Context) =>
	isWide(c)
		? { x: Math.min(c.w * 0.36, c.h * 0.68), y: c.h * 0.335 }
		: { x: c.w * 0.56, y: c.h * 0.365 };

const ringSide = (i: number, c: Context) =>
	RING[i][0] * (isWide(c) ? Math.min(c.w, c.h * 1.7) : c.w * 1.9);

function onRing(i: number, angle: number, c: Context): Tile {
	const reach = ringReach(c);
	return tile(i, {
		x: c.w / 2 + Math.sin(angle) * reach.x * RING[i][1],
		y: c.h * 0.52 - Math.cos(angle) * reach.y * RING[i][1],
		...shaped(i, ringSide(i, c)),
		z: RING[i][0] * 100,
	});
}

const ring = (i: number, c: Context): Tile =>
	i < TWELVE ? onRing(i, ringAngle(i, c), c) : hidden(c, i);

function heroToRing(i: number, s: number, c: Context): Tile {
	if (i >= TWELVE) return hidden(c, i);
	const from = inLetter(
		i,
		c.slots[i],
		Math.max(c.flips[i], (s - 0.014 * i) / 0.18),
	);
	const m = inOut((s - 0.3 - 0.014 * i) / 0.95, 3.2);
	const swing = (1 - outExpo((s - 0.3) / 1.28)) * 1.9;
	const to = onRing(i, ringAngle(i, c) - swing, c);
	return {
		...to,
		x: lerp(from.x, to.x, m),
		y: lerp(from.y, to.y, m),
		w: lerp(from.w, to.w, m),
		h: lerp(from.h, to.h, m),
		alpha: from.alpha,
	};
}

/* ----------------------------------------------------------------- wheel */

const WHEEL_SIZES = [
	1, 0.72, 0.5, 0.92, 0.6, 0.84, 0.46, 1, 0.66, 0.8, 0.5, 0.94, 0.58, 0.76, 1,
	0.52, 0.86, 0.62, 0.74,
];
const wheelStep = TAU / POOL;

export const wheelTurn = (c: Context) => c.reel + c.turn;

const wheelRadius = (c: Context) =>
	isWide(c) ? Math.min(c.w * 0.47, c.h * 0.74) : c.w * 0.92;
const wheelTop = (c: Context) => c.h * (isWide(c) ? 0.31 : 0.33);

const sway = (c: Context) => Math.sin(c.time * 0.45) * 0.012;

const wheelAngle = (i: number, c: Context) =>
	wrap(i - wheelTurn(c), POOL) * wheelStep + sway(c);

/** The empty frame. The DOM lays its words over it. */
export const blankSide = (c: { w: number; h: number }) =>
	Math.max(200, isWide(c) ? Math.min(c.w * 0.2, c.h * 0.29) : c.w * 0.58);

function onWheel(i: number, a: number, r: number, cy: number, c: Context) {
	const side =
		i === BLANK
			? blankSide(c)
			: WHEEL_SIZES[i % WHEEL_SIZES.length] *
				(isWide(c) ? Math.min(c.w * 0.165, c.h * 0.25) : c.w * 0.36);
	return tile(i, {
		x: c.w / 2 + Math.sin(a) * r,
		y: cy - Math.cos(a) * r,
		...shaped(i, side),
		rot: a,
		z: i === BLANK ? 40 : (i * 7) % 19,
	});
}

const wheel = (i: number, c: Context): Tile =>
	onWheel(i, wheelAngle(i, c), wheelRadius(c), wheelTop(c) + wheelRadius(c), c);

/** The ring opens into the wheel: same photos, same circle, one short turn. */
function ringToWheel(i: number, s: number, c: Context): Tile {
	const m = inOut(s / CUTS[1], 2.8);
	const to = wheel(i, c);
	const small = i < TWELVE ? ring(i, c) : { ...to, w: 0, h: 0 };
	// Both circles run in the same order, so each photo only has to slide along.
	const rest = (n: number) => (n - wheelTurn(c)) * wheelStep;
	const turns = Math.round((ringAngle(3, c) - rest(3)) / TAU) * TAU;
	const start = i < TWELVE ? ringAngle(i, c) - turns : rest(i);
	const reach = ringReach(c);
	const stretch = i < TWELVE ? RING[i][1] : 1;
	const a = lerp(start, rest(i) + sway(c), m);
	const r = wheelRadius(c);
	// The rest join out of sight, below the page.
	const size = i < TWELVE ? m : outCubic((s - 0.85) / 0.4);
	return {
		...to,
		x: c.w / 2 + Math.sin(a) * lerp(reach.x * stretch, r, m),
		y:
			lerp(c.h * 0.52, wheelTop(c) + r, m) -
			Math.cos(a) * lerp(reach.y * stretch, r, m),
		w: lerp(small.w, to.w, size),
		h: lerp(small.h, to.h, size),
		rot: to.rot * m,
		z: lerp(small.z, to.z, m),
	};
}

/** The wheel rolls on and sets below the page. */
function wheelToPartners(i: number, s: number, c: Context): Tile {
	if (s >= WHEEL_SET) return hidden(c, i);
	const r = wheelRadius(c);
	const a = wheelAngle(i, c) + inCubic(s / WHEEL_SET) * 1.4;
	const drop = inOut(s / WHEEL_SET, 2.6) * c.full * 1.1;
	return onWheel(i, a, r, wheelTop(c) + r + drop, c);
}
const WHEEL_SET = 0.85;

/* ----------------------------------------------------------- the running order */

const HOLDS = [hero, ring, wheel, (i: number, c: Context) => hidden(c, i), end];
const MOVES = [heroToRing, ringToWheel, wheelToPartners, partnersToEnd];

export const hold = (scene: number, i: number, c: Context): Tile =>
	HOLDS[scene](i, c);

export const move = (cut: number, s: number, i: number, c: Context): Tile =>
	MOVES[cut](i, s, c);

/** A flick past several scenes: one burst from wherever things are. */
export function jump(from: Tile, to: Tile, s: number, i: number): Tile {
	const m = inOut((s - 0.006 * i) / (JUMP - 0.006 * POOL), 3.6);
	if (from.alpha === 0 && to.alpha === 0) return to;
	const a = from.alpha === 0 ? { ...to, w: 0, h: 0 } : from;
	const b = to.alpha === 0 ? { ...from, w: 0, h: 0 } : to;
	return {
		...b,
		x: lerp(a.x, b.x, m),
		y: lerp(a.y, b.y, m),
		w: lerp(a.w, b.w, m),
		h: lerp(a.h, b.h, m),
		rot: lerp(a.rot, b.rot, m),
	};
}

export const groundOf = (scene: number): Rgb =>
	scene === 1 || scene === 3 ? WHITE : BLACK;

/** When the new ground starts to open from the middle, and how long it takes. */
const IRISES = [
	[0.56, 0.72],
	[0.1, 0.72],
	[0.2, 0.6],
	[0, 0.58],
];

/** The white dot that "Ambition" shrinks into, before it opens into the page. */
const seed = (c: Context) => Math.min(c.w, c.h) * 0.02;

export function groundAt(cut: number, s: number, c: Context): Ground {
	const to = groundOf(cut + 1);
	const base = groundOf(cut);
	const [start, length] = IRISES[cut];
	const dot = cut === 0 ? seed(c) * outCubic((s - 0.42) / 0.14) : 0;
	const r = lerp(dot, irisFull(c), inOut((s - start) / length, 2.6));
	return r >= irisFull(c) ? { base: to } : { base, iris: { color: to, r } };
}
