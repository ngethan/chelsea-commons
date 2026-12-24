import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { DRAWN, paintCity, playOpening } from "./painted-city";

// The first page of a visit opens on the city: painted in the blue before
// sunrise, then lit, then the view climbs and it drops away under the page.
// The home page keeps its city, so it plays its own version (Skyline.tsx).
// The script in __root.tsx decides whether to play it, by setting data-opening
// on <html>: "shut" holds the page back, "up" lets it in.

// Seconds.
const PAINT = 0.7;
const LIGHT = 0.5;
const LIGHT_TIME = 0.5;
const CLIMB = 1.05;
const CLIMB_TIME = 0.9;

/** Slow off the mark, very fast, then a long stop. */
function climb(t: number) {
	return t < 0.38 ? 0.4 * (t / 0.38) ** 3 : 1 - 0.6 * ((1 - t) / 0.62) ** 4;
}

export function Opening() {
	const canvas = useRef<HTMLCanvasElement>(null);
	const isHome = useRouterState({ select: (s) => s.location.pathname === "/" });

	useEffect(() => {
		const html = document.documentElement;
		const city = canvas.current;
		if (html.dataset.opening !== "shut" || !city) return;
		let drew = -1;
		function end() {
			html.style.removeProperty("--climb");
			delete html.dataset.opening;
		}
		const stop = playOpening(paintCity(city), (seconds, paint) => {
			const drawing = Math.floor(seconds * DRAWN);
			if (paint && drawing !== drew) {
				drew = drawing;
				const t = drawing / DRAWN;
				const sun = (t - LIGHT) / LIGHT_TIME;
				paint(Math.min(1, t / PAINT), Math.max(0, Math.min(1, sun)));
			}
			const t = (seconds - CLIMB) / CLIMB_TIME;
			if (!paint || t >= 1) {
				end();
				return false;
			}
			if (t > 0) {
				html.dataset.opening = "up";
				html.style.setProperty("--climb", String(climb(t)));
			}
			return true;
		});
		return () => {
			stop();
			end();
		};
	}, []);

	if (isHome) return null;
	return (
		<div aria-hidden="true" className="opening">
			<canvas ref={canvas} />
		</div>
	);
}
