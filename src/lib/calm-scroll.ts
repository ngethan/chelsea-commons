import { useEffect } from "react";
import { glide } from "./glide";

// Screens a second. However hard the wheel is thrown, the page goes no faster.
const TOP_SPEED = 2.4;
// Screens the page may still owe, so it stops soon after the hand does.
const OWED = 0.9;

/**
 * Gives the wheel weight: the page follows closely, never fast, and always lands
 * where it was sent. Touch, keys, the scrollbar and links stay the browser's own.
 */
export function useCalmScroll() {
	useEffect(() => {
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let at = 0;
		let goal = 0;
		let frame = 0;
		let last = 0;
		function draw(now: number) {
			frame = 0;
			// Something else moved the page, so it is no longer ours to move.
			if (Math.abs(scrollY - at) > 2) return;
			// A frame's time can be from just before the wheel turned.
			const dt = Math.max(0, Math.min((now - last) / 1000, 0.05));
			last = Math.max(last, now);
			at = glide(at, goal, dt, TOP_SPEED * innerHeight);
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
				document.querySelector("[role=dialog]")
			)
				return;
			e.preventDefault();
			if (!frame) {
				at = scrollY;
				goal = at;
				last = performance.now();
				frame = requestAnimationFrame(draw);
			}
			const unit = [1, 16, innerHeight][e.deltaMode];
			const end = document.documentElement.scrollHeight - innerHeight;
			const owed = OWED * innerHeight;
			goal = Math.max(at - owed, Math.min(at + owed, goal + e.deltaY * unit));
			goal = Math.max(0, Math.min(end, goal));
		}
		window.addEventListener("wheel", wheel, { passive: false });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener("wheel", wheel);
		};
	}, []);
}
