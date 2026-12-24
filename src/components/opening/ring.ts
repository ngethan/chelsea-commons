import { cubicBezier } from "motion/react";
import { photos } from "../heroPhotos";
import type { Shot } from "./show";

// Measured from the reel.
const launch = cubicBezier(0.69, 0, 0.92, 0.06);
const settle = cubicBezier(0.07, 0.73, 0.25, 0.96);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The launch, then the settle, joined where their speeds match. */
export function burst(t: number, up: number, down: number) {
	const share = 10.43 / down / (11.75 / up + 10.43 / down);
	if (t < up) return share * launch(clamp(t / up));
	return share + (1 - share) * settle(clamp((t - up) / down));
}

const move = (t: number, late = 0) => burst(t - late, 0.45, 1);

/**
 * The second half of the opening, from 0 seconds: one photo in the middle of
 * the screen turns out to be all of them, and opens onto the page.
 */
export function openRing({
	hero,
	header,
	main,
	width,
	height,
	from,
	set,
}: {
	/** The page's own first screen on home, null elsewhere. */
	hero: HTMLElement | null;
	header: HTMLElement | null;
	main: HTMLElement;
	width: number;
	height: number;
	/** The photo that is up, and its box. */
	from: { id: number; box: Shot["box"] };
	/** Sets styles that are cleared again when the opening ends. */
	set(el: Element | null | undefined, styles: Record<string, string>): void;
}) {
	const first = photos.findIndex(([id]) => id === from.id);
	const behind = { w: from.box.w * 0.92, h: from.box.h * 0.92 };
	// The page is only seen through the opening.
	const seen = hero
		? [
				hero.querySelector("[data-headline]"),
				hero.querySelector(".orbit-cue"),
				header,
			]
		: [header, main];
	const places = seen.map((el) => el?.getBoundingClientRect());
	return {
		length: hero ? 1.45 : 1.25,
		frame(t: number) {
			const k = move(t, 0.08);
			const open = clamp((k - 0.55) / 0.45) ** 2;
			const x = Math.max(0, mix(k * width * 0.4, width, open) - 50);
			const y = Math.max(0, mix(k * height * 0.27, height, open) - 60);
			set(hero?.querySelector("[data-ring]"), {
				zIndex: t < 0.8 ? "1" : "auto",
			});
			for (const [n, el] of seen.entries()) {
				const r = places[n] ?? new DOMRect();
				set(el, {
					clipPath: `ellipse(${x}px ${y}px at ${width / 2 - r.x}px ${height / 2 - r.y}px)`,
				});
			}
		},
		shot(i: number, t: number): Shot {
			const k = move(t, i === first ? 0 : 0.02);
			return {
				turn: -2 * (1 - k),
				free: k,
				box: i === first ? from.box : behind,
				first: i === first,
				// Elsewhere the ring keeps going, past the edges of the screen.
				spread: hero ? 1 : 1 + 1.8 * k,
			};
		},
	};
}
