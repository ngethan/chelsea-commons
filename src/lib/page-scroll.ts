import { useEffect } from "react";
import { glide } from "./glide";

// Screens a second. A hard flick of the wheel moves the page no faster.
const TOP_SPEED = 2.6;
// How far ahead of the page the wheel can get, in screens, so it stops when you do.
const AHEAD = 0.9;

function scrollsItself(node: EventTarget | null) {
	for (let el = node; el instanceof Element; el = el.parentElement) {
		if (el === document.body) return false;
		if (el.scrollHeight <= el.clientHeight) continue;
		if (/auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
	}
	return false;
}

/** Gives the wheel some weight: the page follows it closely, with a top speed. */
export function useEasyScroll(on: boolean) {
	useEffect(() => {
		if (!on || !matchMedia("(pointer: fine)").matches) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let goal: number | null = null;
		let at = 0;
		let wrote = 0;
		let last = 0;
		let frame = 0;
		function step(now: number) {
			frame = 0;
			// The keyboard, a link or the scrollbar moved the page: that wins.
			if (goal === null || Math.abs(scrollY - wrote) > 2) {
				goal = null;
				return;
			}
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 1 / 60;
			last = now;
			at = glide(at, goal, dt, TOP_SPEED * innerHeight);
			window.scrollTo({ top: at, behavior: "instant" });
			wrote = scrollY;
			if (at === goal) goal = null;
			else frame = requestAnimationFrame(step);
		}
		function wheel(e: WheelEvent) {
			if (e.defaultPrevented || e.ctrlKey || e.shiftKey || reduced.matches)
				return;
			if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
			if (
				getComputedStyle(document.body).overflowY === "hidden" ||
				scrollsItself(e.target)
			)
				return;
			e.preventDefault();
			const unit = [1, 16, innerHeight][e.deltaMode];
			if (goal === null) {
				goal = at = wrote = scrollY;
				last = 0;
			}
			const reach = AHEAD * innerHeight;
			const end = document.documentElement.scrollHeight - innerHeight;
			goal = Math.max(at - reach, Math.min(at + reach, goal + e.deltaY * unit));
			goal = Math.max(0, Math.min(end, goal));
			if (!frame) frame = requestAnimationFrame(step);
		}
		window.addEventListener("wheel", wheel, { passive: false });
		return () => {
			window.removeEventListener("wheel", wheel);
			cancelAnimationFrame(frame);
		};
	}, [on]);
}
