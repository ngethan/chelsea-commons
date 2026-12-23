/**
 * The layout behind the landing page hero. Everything on screen, words
 * included, is a cell in a row. A cell never overlaps another: when one opens
 * or leans in, its row shares out what is left and the rest scoot over.
 */

export type Word = "Ambition" | "loves" | "company";

/** Where a photo can stand. `order` is its place in the arrival sequence. */
type Spot = { weight: number; order: number | "finale" };

type RowPlan = {
	/** Share of the height left over by the type. Rows with a word have none. */
	height?: number;
	cells: (Word | Spot)[];
};

const at = (order: Spot["order"], weight: number): Spot => ({ order, weight });

const WIDE: RowPlan[] = [
	{ height: 1.1, cells: [at(6, 1), at(1, 1.7), at(9, 1), at(4, 1.4)] },
	{ cells: ["Ambition", at(5, 0.7), "loves", at(0, 1)] },
	{ cells: [at(3, 1), "company", at(8, 0.8), at(10, 0.6)] },
	{ height: 1, cells: [at(2, 1), at("finale", 1.6), at(7, 1)] },
];

const TALL: RowPlan[] = [
	{ height: 1, cells: [at(1, 1.3), at(4, 1)] },
	{ cells: ["Ambition", at(5, 1)] },
	{ cells: [at(8, 0.8), "loves", at(0, 1)] },
	{ cells: ["company", at(6, 1)] },
	{ height: 1.1, cells: [at(3, 1), at("finale", 1.7)] },
	{ height: 0.9, cells: [at(2, 1), at(7, 0.8)] },
];

export const planFor = (width: number, height: number) =>
	height >= width ? TALL : WIDE;

/** Seconds from the start: alone, then one, then a few, then everyone. */
export const arrivalTime = (order: number) =>
	[0, 0.9, 1.65, 1.9, 2.15][order] ?? 2.7 + (order - 5) * 0.085;

export type Spring = { x: number; v: number; to: number };

export const spring = (x: number, to = x): Spring => ({ x, v: 0, to });

export function stepSpring(s: Spring, dt: number, speed = 7, damping = 0.82) {
	s.v += (speed * speed * (s.to - s.x) - 2 * damping * speed * s.v) * dt;
	s.x += s.v * dt;
}

export type PhotoCell = {
	photo: number;
	weight: number;
	/** 0 is a closed slit, 1 is a full place in the row. */
	open: Spring;
	/** How far the others are making room for it. */
	lean: Spring;
	/** Seconds since it arrived. */
	age: number;
};

export type Row = {
	height: number;
	open: Spring;
	lean: Spring;
	/** Combined weight of every spot in the plan. */
	planned: number;
	cells: (Word | PhotoCell)[];
};

export type Rect = { x: number; y: number; w: number; h: number };
export type Placed = Rect & { cell: Word | PhotoCell | "you"; row: number };

export type Frame = {
	/** The area the crowd fills, below the nav. */
	area: Rect;
	gap: number;
	typeHeight: number;
	wordWidths: Record<Word, number>;
	/** The RSVP tile keeps the bottom right corner, so it is always there to tap. */
	you: { w: number; h: number };
};

export const isPhoto = (cell: Placed["cell"]): cell is PhotoCell =>
	typeof cell === "object";

const share = (cell: PhotoCell) =>
	Math.max(0, cell.open.x) * cell.weight * Math.max(0.1, cell.lean.x);

/**
 * `settled` runs from 0 to 1 as the crowd finishes arriving. Before that a row
 * is only as wide as the photos in it; after, whoever is there fills it.
 */
export function layoutCrowd(
	rows: Row[],
	{ area, gap, typeHeight, wordWidths, you }: Frame,
	settled: number,
): Placed[] {
	const placed: Placed[] = [];
	const isType = (row: Row) => row.height === 0;
	const last = rows.length - 1;

	const presence = (row: Row) => (isType(row) ? 1 : Math.max(0, row.open.x));
	const gaps = gap * (rows.reduce((sum, row) => sum + presence(row), 0) - 1);
	const typeTotal = rows.filter(isType).length * typeHeight;
	const spare = Math.max(0, area.h - typeTotal - gaps);
	const tall = (row: Row) => presence(row) * row.height * row.lean.x;
	const present = rows.reduce((sum, row) => sum + tall(row), 0);
	const plannedTall = rows.reduce((sum, row) => sum + row.height, 0);
	const tallest = Math.max(present, plannedTall * (1 - settled), 1e-6);

	let y =
		area.y + (area.h - typeTotal - gaps - (spare * present) / tallest) / 2;

	rows.forEach((row, r) => {
		const h = isType(row) ? typeHeight : (spare * tall(row)) / tallest;
		const width = area.w - (r === last ? you.w + gap : 0);
		const photos = row.cells.filter(isPhoto);
		const words = row.cells.filter((c): c is Word => !isPhoto(c));
		const openness = photos.reduce((sum, c) => sum + Math.max(0, c.open.x), 0);
		const fixed =
			words.reduce((sum, word) => sum + wordWidths[word], 0) +
			gap * Math.max(0, openness + words.length - 1);
		const room = Math.max(0, width - fixed);
		const wanted = photos.reduce((sum, c) => sum + share(c), 0);
		const widest = Math.max(wanted, row.planned * (1 - settled), 1e-6);

		let x = area.x + (width - fixed - (room * wanted) / widest) / 2;
		for (const cell of row.cells) {
			const w = isPhoto(cell)
				? (room * share(cell)) / widest
				: wordWidths[cell];
			placed.push({ cell, row: r, x, y, w, h });
			x += w + gap * (isPhoto(cell) ? Math.max(0, cell.open.x) : 1);
		}

		if (r === last) {
			const youH = you.h + (Math.max(h, you.h) - you.h) * presence(row);
			placed.push({
				cell: "you",
				row: r,
				x: area.x + area.w - you.w,
				y: area.y + area.h - youH,
				w: you.w,
				h: youH,
			});
		}
		y += h + gap * presence(row);
	});

	return placed;
}

/** Grow one cell to `full`, pushing everything else out past the edges. */
export function openUp(
	placed: Placed[],
	target: Placed,
	full: Rect,
	amount: number,
): Placed[] {
	const mix = (a: number, b: number) => a + (b - a) * amount;
	const left = mix(target.x, full.x);
	const top = mix(target.y, full.y);
	const right = mix(target.x + target.w, full.x + full.w);
	const bottom = mix(target.y + target.h, full.y + full.h);

	return placed.map((p) => {
		if (p === target)
			return { ...p, x: left, y: top, w: right - left, h: bottom - top };
		if (p.row < target.row) return { ...p, y: p.y + top - target.y };
		if (p.row > target.row)
			return { ...p, y: p.y + bottom - (target.y + target.h) };
		const shift =
			p.x < target.x ? left - target.x : right - (target.x + target.w);
		return { ...p, x: p.x + shift, y: top, h: bottom - top };
	});
}

/** The part of an image that covers a tile, centred on its focus point. */
export function coverCrop(
	image: { width: number; height: number },
	tile: { w: number; h: number },
	focus: readonly [number, number],
	zoom = 1,
) {
	const scale = Math.max(tile.w / image.width, tile.h / image.height) * zoom;
	const w = tile.w / scale;
	const h = tile.h / scale;
	const within = (centre: number, size: number, limit: number) =>
		Math.min(limit - size, Math.max(0, centre - size / 2));
	return {
		x: within(focus[0] * image.width, w, image.width),
		y: within(focus[1] * image.height, h, image.height),
		w,
		h,
	};
}

/** The rows with nobody in them yet, and who goes where. */
export function openRows(plan: RowPlan[]) {
	const spots: { row: number; index: number; spot: Spot }[] = [];
	const rows = plan.map((row, r): Row => {
		row.cells.forEach((cell, index) => {
			if (typeof cell === "object") spots.push({ row: r, index, spot: cell });
		});
		return {
			height: row.height ?? 0,
			open: spring(0),
			lean: spring(1),
			planned: row.cells.reduce(
				(sum, c) => sum + (typeof c === "object" ? c.weight : 0),
				0,
			),
			cells: row.cells.filter((c): c is Word => typeof c === "string"),
		};
	});
	return { rows, spots };
}
