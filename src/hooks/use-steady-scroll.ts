import { useEffect } from "react";
import { glide } from "../lib/glide";

// Screens a second. A hard flick of the wheel never moves the page faster.
const TOP = 2.6;
// Screens. Turning the wheel further than this ahead of the page is dropped, so it stops when you do.
const LEAD = 0.7;

/**
 * Gives a mouse wheel or trackpad some weight: the page follows closely, has a
 * top speed and settles softly. Keys, the scrollbar, touch and links are the
 * browser's own, and any of them takes over at once.
 */
export function useSteadyScroll() {
	useEffect(() => {
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let at = 0;
		let goal = 0;
		let frame = 0;
		let last = 0;
		function draw(now: number) {
			frame = 0;
			// Somebody else moved the page.
			if (Math.abs(scrollY - at) > 2) return;
			const dt = Math.min((now - last) / 1000, 0.05);
			last = now;
			at = glide(at, goal, dt, TOP * innerHeight);
			scrollTo({ top: at, behavior: "instant" });
			if (at !== goal) frame = requestAnimationFrame(draw);
		}
		function wheel(e: WheelEvent) {
			if (
				e.defaultPrevented ||
				e.ctrlKey ||
				e.shiftKey ||
				reduced.matches ||
				Math.abs(e.deltaX) > Math.abs(e.deltaY) ||
				// The phone menu holds the page still while it is open.
				document.body.hasAttribute("data-scroll-locked")
			)
				return;
			e.preventDefault();
			const unit = [1, 16, innerHeight][e.deltaMode];
			if (!frame || Math.abs(scrollY - at) > 2) {
				at = goal = scrollY;
				last = performance.now();
			}
			// Turning back answers at once.
			if ((goal - at) * e.deltaY < 0) goal = at;
			const lead = LEAD * innerHeight;
			const end = document.documentElement.scrollHeight - innerHeight;
			goal = Math.max(at - lead, Math.min(at + lead, goal + e.deltaY * unit));
			goal = Math.max(0, Math.min(end, goal));
			if (!frame) frame = requestAnimationFrame(draw);
		}
		addEventListener("wheel", wheel, { passive: false });
		return () => {
			removeEventListener("wheel", wheel);
			cancelAnimationFrame(frame);
		};
	}, []);
}
