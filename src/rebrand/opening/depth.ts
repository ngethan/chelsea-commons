import { cubicBezier } from "motion/react";
import type { Shot } from "./show";

const glide = cubicBezier(0.7, 0, 0.1, 1);
const settle = cubicBezier(0.2, 0.6, 0.2, 1);
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** The nearest photo in PhotoDepth, which is also the cycle's last. */
export const NEAREST = 15;
const GLIDE = 1.05;
/** When the first of the others arrives, how far apart they are, how long each takes. */
const FIRST = 0.4;
const APART = 0.14;
const ARRIVE = 0.8;

/**
 * The second half of the opening on a phone, from 0 seconds: the last photo
 * comes forward to be the nearest, and the rest follow from far to near.
 */
export function openDepth({
	hero,
	header,
	box,
	set,
}: {
	hero: HTMLElement;
	header: HTMLElement | null;
	/** The last photo's box, in the middle of the hero. */
	box: Shot["box"];
	/** Sets styles that are cleared again when the opening ends. */
	set(el: Element | null | undefined, styles: Record<string, string>): void;
}) {
	const nearest = hero.querySelector<HTMLElement>(`[data-photo="${NEAREST}"]`);
	const rest = [...hero.querySelectorAll<HTMLElement>("[data-photo]")].filter(
		(el) => el !== nearest,
	);
	const words = [
		hero.querySelector("h1"),
		hero.querySelector(".orbit-cue"),
		hero.querySelector(".depth-pause"),
		header,
	];
	const screen = hero.getBoundingClientRect();
	const place = nearest?.getBoundingClientRect() ?? new DOMRect();
	/** Its box is drawn this much smaller than it is laid out. */
	const drawn = nearest ? place.width / nearest.offsetWidth : 1;
	const corner = nearest
		? Number.parseFloat(getComputedStyle(nearest).borderRadius)
		: 0;
	const scale = Math.max(box.w / place.width, box.h / place.height);
	const x = screen.x + screen.width / 2 - (place.x + place.width / 2);
	const y = screen.y + screen.height / 2 - (place.y + place.height / 2);
	const trim = [
		(place.height - box.h / scale) / 2,
		(place.width - box.w / scale) / 2,
	];
	return {
		length: FIRST + APART * (rest.length - 1) + ARRIVE,
		frame(t: number) {
			const away = 1 - glide(clamp(t / GLIDE));
			const size = 1 + (scale - 1) * away;
			set(nearest, {
				transform: `translate(${(x * away) / drawn}px,${(y * away) / drawn}px) scale(${size})`,
				clipPath: `inset(${trim.map((v) => `${(v * away) / drawn}px`).join(" ")} round ${(5 * away + corner * drawn * (1 - away)) / size / drawn}px)`,
			});
			for (const [i, el] of rest.entries()) {
				const k = settle(clamp((t - FIRST - APART * i) / ARRIVE));
				set(el, {
					opacity: String(k),
					transform: `scale(${0.8 + 0.2 * k})`,
				});
			}
			const shown = String(clamp((t - 0.38) / 0.32));
			for (const el of words) set(el, { opacity: shown });
		},
		// The ring is out of sight. If the phone is turned, it's simply there.
		shot: (): Shot => ({ turn: 0, free: 1, box, first: false }),
	};
}
