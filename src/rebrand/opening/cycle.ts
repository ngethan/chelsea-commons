import { fill } from "../heroPhotos";

/**
 * The first half of the opening: photos switching around one fixed point. It
 * knows nothing about the hero, which waits underneath showing `last` in `SPOT`.
 * The last cut uncovers it, so nothing is swapped when it opens.
 */

/**
 * WebP id, size in CSS pixels, and the part of the photo that shows (left, top,
 * right and bottom, as shares). Tall, wide and square take turns, so every cut
 * changes the shape, and they grow toward the last.
 *
 * Quick cuts are safe for photosensitive people if everything that changes fits
 * in a quarter of a 341 x 256 area (WCAG 2.3.1), which is 21,824 square pixels.
 * All these outlines together cover 20,872, on every screen.
 */
export const CYCLE = [
	{ id: 34, w: 64, h: 82, crop: [0.3, 0, 0.78, 0.92] },
	{ id: 10, w: 108, h: 60, crop: [0, 0.08, 1, 0.92] },
	{ id: 28, w: 78, h: 76, crop: [0, 0.2, 0.55, 1] },
	{ id: 2, w: 70, h: 102, crop: [0, 0.4, 0.42, 1] },
	{ id: 5, w: 140, h: 64, crop: [0, 0.44, 1, 0.88] },
	{ id: 13, w: 94, h: 86, crop: [0.26, 0.32, 0.82, 1] },
	{ id: 29, w: 82, h: 116, crop: [0.5, 0.24, 1, 0.95] },
	{ id: 32, w: 146, h: 92, crop: [0, 0, 1, 0.95] },
	{ id: 33, w: 106, h: 104, crop: [0.2, 0.15, 0.75, 0.95] },
	{ id: 19, w: 88, h: 136, crop: [0.15, 0.27, 0.68, 1] },
	{ id: 15, w: 172, h: 106, crop: [0.05, 0.2, 1, 0.78] },
] as const;
/** Where the last photo is, whichever that turns out to be. */
export const SPOT = { w: 172, h: 106 };
/** White, and a little larger than every photo, so it hides the hero. */
export const STAGE = { w: 176, h: 140 };
/**
 * How long each photo before the last stays, in sixtieths of a second. Every
 * cut is slower than the one before, like a wheel coming to rest.
 */
const TURNS = [3, 4, 5, 6, 7, 8, 10, 12, 14, 17];
/** Seconds the last one holds. The slow start of the move adds to it. */
const HOLD = 0.05;
type Crop = readonly [number, number, number, number];
const WHOLE: Crop = [0, 0, 1, 1];
type Loaded = {
	id: number;
	w: number;
	h: number;
	crop: Crop;
	image: HTMLImageElement;
};

/** Phones get them already cropped, and the last one as the hero shows it. */
export const cycleSources = (phone: boolean) =>
	CYCLE.map(({ id }, n) =>
		!phone
			? `/orbit/${id}.webp`
			: n < CYCLE.length - 1
				? `/orbit/phone/opening-${id}.webp`
				: `/orbit/phone/${id}.webp`,
	);

/** Loads and decodes the photos. `ready` fills up in the order above. */
export function loadCycle(phone: boolean) {
	const sources = cycleSources(phone);
	const loaded = new Map<number, HTMLImageElement>();
	const all = CYCLE.map(async ({ id }, n) => {
		const image = new Image();
		image.src = sources[n];
		await image.decode().then(
			() => loaded.set(id, image),
			() => {},
		);
	});
	return {
		done: Promise.all(all),
		ready: (): Loaded[] =>
			CYCLE.flatMap((photo) => {
				const image = loaded.get(photo.id);
				if (!image) return [];
				return [{ ...photo, image, ...(phone && { crop: WHOLE }) }];
			}),
	};
}

/** With fewer photos it still starts as fast and ends as slow. */
const turnsFor = (count: number) =>
	Array.from(
		{ length: count - 1 },
		(_, n) => TURNS[Math.round((n * (TURNS.length - 1)) / (count - 2))],
	);

/** Which photo is up at `t` seconds, out of `count`. */
export function turnAt(t: number, count: number) {
	// Half a frame early, so a screen's own rounding can't move a cut.
	let left = Math.floor(t * 60 + 0.5);
	const turns = turnsFor(count);
	let n = 0;
	while (n < count - 1 && left >= turns[n]) left -= turns[n++];
	return n;
}

/** Seconds until the hero opens. */
export const cycleLength = (count: number) =>
	turnsFor(count).reduce((sum, n) => sum + n, 0) / 60 + HOLD;

/** Draws the photos at their final size up front, so a cut is only a copy. */
export function startCycle(canvas: HTMLCanvasElement, ready: Loaded[]) {
	const width = Math.round(STAGE.w * devicePixelRatio);
	const height = Math.round(STAGE.h * devicePixelRatio);
	const prints = ready.slice(0, -1).map(({ image, crop, w, h }) => {
		const paper = document.createElement("canvas");
		Object.assign(paper, { width, height });
		const pen = paper.getContext("2d");
		if (!pen) return paper;
		pen.fillStyle = "#fff";
		pen.fillRect(0, 0, width, height);
		pen.scale(width / STAGE.w, height / STAGE.h);
		pen.translate((STAGE.w - w) / 2, (STAGE.h - h) / 2);
		pen.beginPath();
		pen.roundRect(0, 0, w, h, 5);
		pen.clip();
		pen.imageSmoothingQuality = "high";
		const size = { w: image.naturalWidth, h: image.naturalHeight };
		const { scale, left, top } = fill(crop, size, { w, h });
		pen.drawImage(image, left, top, w / scale, h / scale, 0, 0, w, h);
		return paper;
	});
	Object.assign(canvas, { width, height });
	const pen = canvas.getContext("2d");
	let up = -1;
	return {
		length: cycleLength(ready.length),
		last: ready[ready.length - 1].id,
		draw(t: number) {
			const n = turnAt(t, ready.length);
			if (n === up) return;
			up = n;
			if (prints[n]) pen?.drawImage(prints[n], 0, 0);
			canvas.style.visibility = prints[n] ? "visible" : "hidden";
		},
	};
}
