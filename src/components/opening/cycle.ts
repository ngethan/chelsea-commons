import { fill, photos } from "../heroPhotos";

/**
 * The first half of the opening: photos switching in one small, fixed spot.
 * It knows nothing about the hero, which waits underneath showing `last` in
 * `SPOT`. The last cut uncovers it, so nothing is swapped when it opens.
 */

// WebP ids. Small groups and crowds, indoors and out, getting lighter overall.
export const CYCLE = [34, 28, 19, 2, 10, 5, 13, 32, 33, 9, 15];
/**
 * How long each photo before the last stays, in sixtieths of a second. Every
 * cut is slower than the one before, like a wheel coming to rest.
 */
const TURNS = [3, 4, 5, 6, 7, 8, 10, 12, 14, 17];
/** Seconds the last one holds. The slow start of the move adds to it. */
const HOLD = 0.05;
/**
 * CSS pixels, the same on every screen. Quick cuts are safe for photosensitive
 * people below a quarter of a 341 x 256 area (WCAG 2.3.1), which is 21,824
 * square pixels. This is 20,480, so don't make it larger.
 */
export const SPOT = { w: 160, h: 128 };

type Loaded = { id: number; image: HTMLImageElement };

/** Loads and decodes the photos. `ready` fills up in the order above. */
export function loadCycle() {
	const loaded = new Map<number, HTMLImageElement>();
	const all = CYCLE.map(async (id) => {
		const image = new Image();
		image.src = `/orbit/${id}.webp`;
		await image.decode().then(
			() => loaded.set(id, image),
			() => {},
		);
	});
	return {
		done: Promise.all(all),
		ready: (): Loaded[] =>
			CYCLE.flatMap((id) => {
				const image = loaded.get(id);
				return image ? [{ id, image }] : [];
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
	const w = Math.round(SPOT.w * devicePixelRatio);
	const h = Math.round(SPOT.h * devicePixelRatio);
	const prints = ready.slice(0, -1).map(({ id, image }) => {
		const print = Object.assign(document.createElement("canvas"), {
			width: w,
			height: h,
		});
		const crop = photos.find((photo) => photo[0] === id)?.[3] ?? [0, 0, 1, 1];
		const size = { w: image.naturalWidth, h: image.naturalHeight };
		const { scale, left, top } = fill(crop, size, SPOT);
		const pen = print.getContext("2d");
		if (pen) pen.imageSmoothingQuality = "high";
		pen?.drawImage(
			image,
			left,
			top,
			SPOT.w / scale,
			SPOT.h / scale,
			0,
			0,
			w,
			h,
		);
		return print;
	});
	Object.assign(canvas, { width: w, height: h });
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
