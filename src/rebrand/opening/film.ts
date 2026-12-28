import { cubicBezier } from "motion/react";
import type { Shot } from "./show";

const grow = cubicBezier(0.7, 0, 0.1, 1);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const GROW = 1.05;
const WORDS = 0.7;

/**
 * The second half of the opening on a page that starts with film, from 0
 * seconds: the last picture in the spot is the film, and it grows to fill the
 * screen.
 */
export function openFilm({
	hero,
	header,
	film,
	height,
	box,
	set,
}: {
	hero: HTMLElement;
	header: HTMLElement | null;
	film: HTMLElement;
	/** The screen's, which the spot is in the middle of. */
	height: number;
	box: Shot["box"];
	/** Sets styles that are cleared again when the opening ends. */
	set(el: Element | null | undefined, styles: Record<string, string>): void;
}) {
	const words = [header, ...hero.querySelectorAll("[data-words]")];
	const focus = Number(film.dataset.film);
	const { offsetWidth: W, offsetHeight: H } = film;
	return {
		length: WORDS + 0.6,
		frame(t: number) {
			const k = grow(clamp(t / GROW));
			const w = mix(box.w, W, k);
			const h = mix(box.h, H, k);
			const scale = Math.max(w / W, h / H);
			const hidden = H - h / scale;
			const top = hidden * focus;
			// From the middle of the screen to the middle of the film's own place.
			const middle = mix(height / 2, H / 2, k);
			const y = middle - H / 2 - (top - hidden / 2) * scale;
			set(film, {
				transform: `translateY(${y}px) scale(${scale})`,
				clipPath: `inset(${top}px ${(W - w / scale) / 2}px ${hidden - top}px round ${(5 * (1 - k)) / scale}px)`,
			});
			// FilmHero holds the first frame until now.
			if (t >= 0) document.documentElement.dataset.filmOpens = "";
			const shown = String(clamp((t - WORDS) / 0.5));
			for (const el of words) set(el, { opacity: shown });
		},
		// The ring is further down the page, and arrives by itself.
		shot: (): Shot => ({ turn: 0, free: 1, box, first: false }),
	};
}
