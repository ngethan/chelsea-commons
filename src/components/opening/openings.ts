import { cubicBezier } from "motion/react";
import type { Ring, Shot } from "./show";

export type Stage = {
	/** The page's own first screen on home, null elsewhere. */
	hero: HTMLElement | null;
	header: HTMLElement | null;
	main: HTMLElement;
	/** The sheet of ink above the page. */
	ink: HTMLElement | null;
	width: number;
	height: number;
	/** Sets styles that are cleared again when the opening ends. */
	set(el: Element | null | undefined, styles: Record<string, string>): void;
};

export type Opening = {
	/** Seconds until the page is on its own. */
	length: number;
	frame(t: number): void;
	shot?(i: number, t: number, ring: Ring): Shot;
};

// Measured from the reel.
const launch = cubicBezier(0.69, 0, 0.92, 0.06);
const settle = cubicBezier(0.07, 0.73, 0.25, 0.96);
const glide = cubicBezier(0.82, 0, 0.03, 1);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The launch, then the settle, joined where their speeds match. */
export function burst(t: number, up: number, down: number) {
	const share = 10.43 / down / (11.75 / up + 10.43 / down);
	if (t < up) return share * launch(clamp(t / up));
	return share + (1 - share) * settle(clamp((t - up) / down));
}

/** The box around the words themselves, not their block. */
function textBox(el: Element) {
	const range = document.createRange();
	range.selectNodeContents(el);
	return range.getBoundingClientRect();
}

/** The page's headline fills the screen, then one hard pull back shows the rest. */
function pullBack({ hero, header, main, width, height, set }: Stage): Opening {
	const START = 0.45;
	const words = hero?.querySelectorAll("h1 [data-word]");
	const title = words?.[0] ?? main.querySelector("h1:not(.sr-only), h2");
	// What arrives together: the rest of the line, the nav, the city names.
	const groups: Element[][] = header ? [[header]] : [];
	if (words) groups.push([...words].slice(1));
	if (hero) groups.push([...hero.querySelectorAll(".orbit-cue > *")]);
	// Elsewhere, everything else on the first screen.
	else
		for (let el = title; el && el !== main; el = el.parentElement)
			for (const near of el.parentElement?.children ?? [])
				if (near !== el && near.getBoundingClientRect().top < height)
					groups.push([near]);
	const home = title ? textBox(title) : new DOMRect(0, 0, width, height);
	const ox = home.x + home.width / 2;
	const oy = home.y + home.height / 2;
	const zoom = Math.min(
		(width * 0.94) / home.width,
		(height * 0.8) / home.height,
	);
	const parts = groups.flatMap((group) => {
		const rects = group.map((el) => el.getBoundingClientRect());
		const left = Math.min(...rects.map((r) => r.left));
		const right = Math.max(...rects.map((r) => r.right));
		const top = Math.min(...rects.map((r) => r.top));
		const bottom = Math.max(...rects.map((r) => r.bottom));
		const x = (left + right) / 2 - ox;
		const y = (top + bottom) / 2 - oy;
		// Far enough to start outside the frame, by the nearest edge.
		const beside = (width + (right - left) * zoom) / 2 / Math.abs(x || 1);
		const beyond = (height + (bottom - top) * zoom) / 2 / Math.abs(y || 1);
		const far = Math.max(zoom ** 1.5, Math.min(beside, beyond) * 1.05);
		const [farX, farY] = beyond < beside ? [zoom, far] : [far, zoom];
		return group.map((el, n) => ({
			el,
			x,
			y,
			farX,
			farY,
			inX: (rects[n].left + rects[n].right) / 2 - ox - x,
			inY: (rects[n].top + rects[n].bottom) / 2 - oy - y,
		}));
	});
	// What waits outside the frame must not widen the page.
	set(main.parentElement, { overflow: "clip" });
	const box = title?.getBoundingClientRect();
	if (box) set(title, { transformOrigin: `${ox - box.x}px ${oy - box.y}px` });
	const move = (t: number) => glide(clamp((t - START) / 1.7));
	return {
		length: 2.2,
		frame(t) {
			const k = move(t);
			// The camera: where the headline is, and how close we are.
			const cx = (width / 2 - ox) * (1 - k);
			const cy = (height / 2 - oy) * (1 - k);
			const scale = zoom ** (1 - k);
			// Painted large once, then only ever scaled down, so it stays sharp.
			set(title, { transform: `translate(${cx}px,${cy}px) scale(${scale})` });
			if (t > 0) set(title, { willChange: "transform" });
			for (const { el, x, y, farX, farY, inX, inY } of parts) {
				const dx = x * (farX ** (1 - k) - 1) + inX * (scale - 1);
				const dy = y * (farY ** (1 - k) - 1) + inY * (scale - 1);
				set(el, {
					transform: `translate(${cx + dx}px,${cy + dy}px) scale(${scale})`,
					willChange: "transform",
				});
			}
		},
		shot(_, t) {
			const k = move(t);
			const far = Math.max(zoom ** 1.5, 4.5) ** (1 - k);
			return { turn: -1.1 * (1 - k), spread: far, grow: far ** 0.5 };
		},
	};
}

/** Rough noise from -1 to 1 for the ink's edge. A new `seed` is a new drawing. */
function rough(n: number, seed: number) {
	const at = (v: number) => {
		const s = Math.sin(v * 127.1 + seed * 311.7) * 43758.5;
		return (s - Math.floor(s)) * 2 - 1;
	};
	const wave = mix(
		at(Math.floor(n / 5)),
		at(Math.floor(n / 5) + 1),
		(n / 5) % 1,
	);
	return 0.65 * wave + 0.35 * at(n);
}

type Point = readonly [number, number];

/** A sheet of ink with rough sides, as a clip path. */
function sheet(corners: Point[], bite: number, seed: number) {
	const sides = 48;
	const points: string[] = [];
	for (const [c, a] of corners.entries()) {
		const b = corners[(c + 1) % 4];
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(dx, dy) || 1;
		for (let n = 0; n < sides; n++) {
			const push = bite * rough(c * sides + n, seed);
			const x = a[0] + (dx * n) / sides - (dy / long) * push;
			const y = a[1] + (dy * n) / sides + (dx / long) * push;
			points.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`);
		}
	}
	return `polygon(${points.join()})`;
}

/** One pull of blue ink prints the line, then is drawn into the RSVP button. */
function onePull({
	hero,
	header,
	main,
	ink,
	width: w,
	height: h,
	set,
}: Stage): Opening {
	const button = header?.querySelector(".rsvp");
	const COVER = 0.55;
	const LIFT = 1.05;
	const LAND = 1.8;
	const edge = 60;
	const at = button?.getBoundingClientRect() ?? new DOMRect(w, 0, 0, 0);
	const [l, r, u, d] = [at.left + 3, at.right - 2, at.top + 3, at.bottom - 3];
	return {
		length: hero ? 2.7 : 2,
		frame(t) {
			// A new drawing ten times a second, like the button's own ink.
			const seed = Math.floor(t * 10);
			const pull = (late: number) =>
				glide(clamp((t - LIFT - late) / (LAND - LIFT - 0.06)));
			let corners: Point[];
			if (t < LIFT) {
				const x = mix(
					-edge,
					w + edge * 3,
					launch(clamp((t + 0.2) / (COVER + 0.2))),
				);
				corners = [
					[-edge, -edge],
					[x, -edge],
					[x - h * 0.08, h + edge],
					[-edge, h + edge],
				];
			} else {
				const go = (a: Point, b: Point, late: number): Point => {
					const k = pull(late);
					return [mix(a[0], b[0], k), mix(a[1], b[1], k)];
				};
				// The far corner lets go first, so the sheet is drawn in, not shrunk.
				corners = [
					go([-edge, -edge], [l, u], 0.03),
					go([w + edge, -edge], [r, u], 0.06),
					go([w + edge, h + edge], [r, d], 0.03),
					go([-edge, h + edge], [l, d], 0),
				];
			}
			const wet = t < LAND;
			set(ink, {
				visibility: wet ? "visible" : "hidden",
				clipPath: wet ? sheet(corners, mix(14, 2, pull(0.03)), seed) : "none",
			});
			button?.toggleAttribute("data-pressed", t > LIFT && t < LAND + 0.18);
			// White until the ink has passed over it.
			for (const el of [header, main, hero?.querySelector(".orbit-cue > *")])
				set(el, { visibility: t < COVER ? "hidden" : "visible" });
		},
		shot(_, t) {
			const k = burst(t - LIFT + 0.1, 0.4, 1.35);
			const far = 1 + 0.7 * (1 - k);
			return { turn: -1.5 * (1 - k), spread: far };
		},
	};
}

/** One photo turns out to be all of them, and opens onto the page. */
function aperture({ hero, header, main, width, height, set }: Stage): Opening {
	const START = 0.45;
	const move = (t: number, late = 0) => burst(t - START - late, 0.55, 1.2);
	// The page is only seen through the opening.
	const seen = hero
		? [hero.querySelector("h1"), hero.querySelector(".orbit-cue"), header]
		: [header, main];
	const places = seen.map((el) => el?.getBoundingClientRect());
	return {
		length: hero ? 2.4 : 2,
		frame(t) {
			const k = move(t, 0.1);
			const open = clamp((k - 0.55) / 0.45) ** 2;
			const x = Math.max(0, mix(k * width * 0.4, width, open) - 50);
			const y = Math.max(0, mix(k * height * 0.27, height, open) - 60);
			set(hero?.querySelector("[data-ring]"), {
				zIndex: t < START + 1 ? "1" : "auto",
			});
			for (const [n, el] of seen.entries()) {
				const r = places[n] ?? new DOMRect();
				set(el, {
					clipPath: `ellipse(${x}px ${y}px at ${width / 2 - r.x}px ${height / 2 - r.y}px)`,
				});
			}
		},
		shot(i, t, { size, widths }) {
			const last = widths.length - 1;
			const k = move(t, (i / last) * 0.03);
			// The last one is on top, and hides the rest.
			const w = size * (i === last ? 1.05 : 0.95);
			return {
				turn: -2 * (1 - k),
				free: k,
				box: { x: 0, y: 0, w, h: w * 0.8 },
				// Elsewhere the ring keeps going, past the edges of the screen.
				spread: hero ? 1 : 1 + 1.8 * k,
			};
		},
	};
}

/** Splits the screen into rows of photos, wide ones wide, edge to edge. */
export function wall(ring: Ring) {
	const { width, height, radius, rise, angles, widths } = ring;
	const rows = ring.phone ? [3, 3, 3, 4, 3, 3] : [5, 4, 5, 5];
	const x = (i: number) => Math.sin(angles[i]) * radius;
	const y = (i: number) => Math.cos(angles[i]) * rise;
	// Each photo gets the spot nearest its place in the ring.
	const order = angles.map((_, i) => i).sort((a, b) => y(a) - y(b));
	const boxes: { x: number; y: number; w: number; h: number }[] = [];
	const h = height / rows.length;
	for (const [n, many] of rows.entries()) {
		const row = order.splice(0, many).sort((a, b) => x(a) - x(b));
		const share = (i: number) => 0.6 + widths[i];
		const all = row.reduce((sum, i) => sum + share(i), 0);
		let left = -width / 2;
		for (const i of row) {
			const w = (width * share(i)) / all;
			// A hair over, so no white shows between them.
			boxes[i] = {
				x: left + w / 2,
				y: (n + 0.5) * h - height / 2,
				w: w + 1,
				h: h + 1,
			};
			left += w;
		}
	}
	return boxes;
}

/** A wall of people, edge to edge. It parts like doors, and the page is behind. */
function fullHouse({ hero, header, main, set }: Stage): Opening {
	const BUILT = 0.62;
	const OPEN = 1.05;
	let boxes: ReturnType<typeof wall> = [];
	let size = 0;
	return {
		length: hero ? 2.6 : 2.2,
		frame(t) {
			for (const el of [
				header,
				hero ? hero.querySelector("h1") : main,
				hero?.querySelector(".orbit-cue"),
			])
				set(el, { visibility: t < BUILT + 0.1 ? "hidden" : "visible" });
			set(hero?.querySelector("[data-ring]"), {
				zIndex: t < OPEN + 0.9 ? "20" : "auto",
			});
		},
		shot(i, t, ring) {
			if (size !== ring.width * ring.height) {
				size = ring.width * ring.height;
				boxes = wall(ring);
			}
			const box = boxes[i];
			const across = Math.abs(box.x) / (ring.width / 2);
			const k = burst(t - OPEN - across * 0.1, 0.42, 1.05);
			return {
				box,
				free: k,
				open: settle(clamp((t - across * 0.22) / 0.4)),
				spread: hero ? 1 : 1 + 1.8 * k,
			};
		},
	};
}

export const OPENINGS = [pullBack, onePull, aperture, fullHouse];
