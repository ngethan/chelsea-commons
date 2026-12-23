/**
 * The layout behind the landing page hero: photos scattered over a field wider
 * than the screen, seen by a camera that drifts, can be thrown, and pushes in
 * on scroll. Positions are measured from the centre of the screen.
 */

export type Point = { x: number; y: number };

export type Spot = Point & {
	/** Width on screen. */
	w: number;
	/** How far from the middle it is drawn, so nearer photos pass faster. */
	depth: number;
};

export type Field = { width: number; height: number; spots: Spot[] };

/** A steady number from 0 to 1 for each index, so the scatter never reshuffles. */
const chance = (index: number, salt: number) => {
	const n = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
	return n - Math.floor(n);
};

/**
 * Loose rows of brick-laid cells, nearest the middle first. More photos make a
 * wider field, never a tighter one.
 */
export function scatter(
	aspects: number[],
	large: boolean[],
	screen: { w: number; h: number },
): Field {
	const portrait = screen.h > screen.w;
	const rows = portrait ? 4 : 3;
	const columns = Math.ceil((aspects.length + (portrait ? 0 : 1)) / rows);
	const cellW = portrait ? screen.w * 0.66 : Math.max(300, screen.w * 0.285);
	const cellH = portrait ? screen.h * 0.262 : screen.h * 0.375;
	const unit = portrait ? screen.w : Math.min(screen.w, screen.h * 1.75);

	const cells: Point[] = [];
	for (let row = 0; row < rows; row++) {
		for (let column = 0; column < columns; column++) {
			const cell = {
				x: (column - (columns - 1) / 2 + (row % 2 ? 0.25 : -0.25)) * cellW,
				// Level with the words, a photo would have to jump across them. The
				// middle row alternates above and below, so it glides past.
				y:
					(row - (rows - 1) / 2) * cellH +
					(!portrait && row === 1 ? (column % 2 ? 0.42 : -0.42) * cellH : 0),
			};
			// The words sit in the middle of the landscape field.
			const underWords = !portrait && row === 1 && Math.abs(cell.x) < cellW / 2;
			if (!underWords) cells.push(cell);
		}
	}
	cells.sort((a, b) => Math.hypot(a.x, a.y * 1.4) - Math.hypot(b.x, b.y * 1.4));

	const spots = aspects.map((aspect, i): Spot => {
		const cell = cells[i % cells.length];
		const [small, big] = portrait ? [0.27, 0.45] : [0.11, 0.215];
		const scale = 0.78 + 0.44 * chance(i, 1);
		// Equal area rather than equal width, so tall photos don't dominate.
		const w = unit * (large[i] ? big : small) * scale * Math.sqrt(aspect / 1.2);
		return {
			x: cell.x + (chance(i, 2) - 0.5) * cellW * 0.22,
			y: cell.y + (chance(i, 3) - 0.5) * cellH * 0.16,
			w,
			depth: (large[i] ? 1.04 : 0.9) + 0.08 * chance(i, 4),
		};
	});
	return { width: columns * cellW, height: rows * cellH, spots };
}

/** Brings a coordinate back into a field centred on 0, so it never runs out. */
export const wrap = (n: number, size: number) =>
	((((n + size / 2) % size) + size) % size) - size / 2;

type Size = { w: number; h: number };

/** 1 where two boxes touch, less when they overlap. Rounded, so it never jumps. */
const apart = (x: number, y: number, a: Size, b: Size, gap = 0) =>
	((x / ((a.w + b.w) / 2 + gap)) ** 8 + (y / ((a.h + b.h) / 2 + gap)) ** 8) **
	0.125;

/**
 * Moves a photo out of the words' way. Far photos barely notice, near ones slide
 * around the edge, and none of them jump.
 */
export function flowAround(at: Point, photo: Size, words: Size): Point {
	const near = apart(at.x, at.y, photo, words);
	if (near < 1e-4) return { x: 0, y: -(photo.h + words.h) / 2 };
	const out = (near ** 6 + 1) ** (1 / 6) / near;
	return { x: at.x * out, y: at.y * out };
}

/** Everyone steps aside for the words, then for each other. */
export function makeRoom(
	spots: Point[],
	photos: Size[],
	words: Size,
	gap: number,
): Point[] {
	const at = spots.map((spot, i) => flowAround(spot, photos[i], words));
	for (let round = 0; round < 6; round++) {
		for (let i = 0; i < at.length; i++) {
			for (let j = i + 1; j < at.length; j++) {
				const x = at[j].x - at[i].x;
				const y = at[j].y - at[i].y;
				const near = apart(x, y, photos[i], photos[j], gap);
				if (near >= 1 || near < 1e-4) continue;
				const push = (1 / near - 1) / 2;
				at[i] = { x: at[i].x - x * push, y: at[i].y - y * push };
				at[j] = { x: at[j].x + x * push, y: at[j].y + y * push };
			}
		}
		at.forEach((point, i) => {
			const near = apart(point.x, point.y, photos[i], words);
			if (near < 1 && near > 1e-4)
				at[i] = { x: point.x / near, y: point.y / near };
		});
	}
	return at;
}

/** How big the photo in focus is once the camera has moved `amount` of the way. */
export const pushScale = (from: number, to: number, amount: number) =>
	from * (to / from) ** amount;

/**
 * Where a photo is once the camera has pushed in on `subject`. The subject goes
 * to the middle of the screen and everyone else slides out past the edges.
 */
export function pushIn(
	at: Point,
	subject: Point,
	{ from, to, amount }: { from: number; to: number; amount: number },
	depth: number,
): Point & { zoom: number } {
	const scale = pushScale(from, to, amount);
	const zoom = (scale / from) ** depth;
	return {
		x: subject.x * (1 - amount) + (at.x - subject.x) * zoom,
		y: subject.y * (1 - amount) + (at.y - subject.y) * zoom,
		zoom,
	};
}

/** Frame-rate independent easing toward a target. */
export const approach = (from: number, to: number, speed: number, dt: number) =>
	from + (to - from) * (1 - Math.exp(-speed * dt));

/**
 * The photo's strongest color, darkened until white text reads on it. Takes
 * RGBA pixels from a small copy of the photo.
 */
export function strongestColor(pixels: ArrayLike<number>): string {
	let best = [0, 0, 0];
	let score = -1;
	for (let i = 0; i < pixels.length; i += 4) {
		const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
		const max = Math.max(...rgb);
		const spread = max - Math.min(...rgb);
		// Every photo has warm skin and wood in it. What sets it apart is the rest.
		const warm = max === rgb[0] && rgb[1] > rgb[2] ? 0.45 : 1;
		const vivid = max === 0 ? 0 : (spread / max) * Math.sqrt(max) * warm;
		if (vivid > score) {
			score = vivid;
			best = rgb;
		}
	}
	const channel = (v: number) => {
		const c = v / 255;
		return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
	};
	const luminance = ([r, g, b]: number[]) =>
		0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
	// 1.05 / (luminance + 0.05) is the contrast with white. 5.2 clears AA.
	while (1.05 / (luminance(best) + 0.05) < 5.2)
		best = best.map((v) => v * 0.95);
	return `rgb(${best.map(Math.round).join(" ")})`;
}
