import { useEffect, useRef } from "react";
import { SETTLE, glide } from "../lib/glide";

// Pixels a second, about two and a half screens. Slow scrolling stays one to one.
const TOP_SPEED = 2200;
// How far the page trails the wheel at that speed. The rest of a hard flick is
// dropped, so the page never runs on after the hand has stopped.
const LEAD = TOP_SPEED * SETTLE;

/**
 * Gives a mouse wheel or trackpad the same glide as the photos. It only moves
 * the page's real scroll position, and only for wheel events: touch, keys, the
 * scroll bar, links and find in page stay the browser's own.
 */
export function usePageGlide<T extends HTMLElement>() {
	const ref = useRef<T>(null);
	useEffect(() => {
		const root = ref.current;
		if (!root) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let frame = 0;
		let last = 0;
		let at = 0;
		let goal = 0;
		function draw(now: number) {
			frame = 0;
			// Something else moved the page, such as a key or a link. Let it.
			if (Math.abs(scrollY - at) > 1) return;
			const seconds = Math.max(0, Math.min((now - last) / 1000, 0.05));
			at = glide(at, goal, seconds, TOP_SPEED);
			last = now;
			window.scrollTo({ top: at, behavior: "instant" });
			if (at !== goal) frame = requestAnimationFrame(draw);
		}
		function wheel(e: WheelEvent) {
			const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey;
			const zooming = e.ctrlKey || (visualViewport?.scale ?? 1) > 1;
			if (e.defaultPrevented || sideways || zooming || reduced.matches) return;
			if (!frame || Math.abs(scrollY - at) > 1) at = goal = scrollY;
			const end = document.documentElement.scrollHeight - innerHeight;
			const next = Math.max(
				0,
				Math.min(
					end,
					Math.max(at - LEAD, Math.min(at + LEAD, goal + e.deltaY)),
				),
			);
			// At either end the browser keeps its own bounce.
			if (next === at && !frame) return;
			e.preventDefault();
			goal = next;
			if (frame) return;
			last = performance.now();
			frame = requestAnimationFrame(draw);
		}
		function stop() {
			cancelAnimationFrame(frame);
			frame = 0;
		}
		root.addEventListener("wheel", wheel, { passive: false });
		window.addEventListener("keydown", stop);
		window.addEventListener("pointerdown", stop);
		return () => {
			stop();
			root.removeEventListener("wheel", wheel);
			window.removeEventListener("keydown", stop);
			window.removeEventListener("pointerdown", stop);
		};
	}, []);
	return ref;
}
