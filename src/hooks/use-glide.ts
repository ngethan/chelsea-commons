import { useEffect, useRef } from "react";
import { glide } from "../lib/glide";

/** Where a slide starts and stops, in pixels. */
export type Ends = (
	box: HTMLElement,
	child: HTMLElement,
) => readonly [number, number];

/**
 * Slides a box's first child sideways, tied to the box's own trip up the screen.
 * `ends` must keep its identity between renders.
 */
export function useGlide<T extends HTMLElement>(ends: Ends) {
	const ref = useRef<T>(null);
	useEffect(() => {
		const root = ref.current;
		const row = root?.firstElementChild;
		if (!root || !(row instanceof HTMLElement)) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let frame = 0;
		let last = 0;
		let x: number | null = null;
		function draw(now: number) {
			frame = 0;
			if (!root || !(row instanceof HTMLElement)) return;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			const box = root.getBoundingClientRect();
			const [start, end] = ends(root, row);
			const trip = (innerHeight - box.top) / (innerHeight + box.height);
			const along = Math.max(0, Math.min(1, trip));
			const goal = reduced.matches ? 0 : start + (end - start) * along;
			x ??= goal;
			x = reduced.matches ? goal : glide(x, goal, dt);
			row.style.transform = x ? `translate3d(${x}px,0,0)` : "";
			if (x !== goal) request();
			else last = 0;
		}
		function request() {
			if (!frame) frame = requestAnimationFrame(draw);
		}
		const watching = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting) {
				window.addEventListener("scroll", request, { passive: true });
				request();
			} else {
				window.removeEventListener("scroll", request);
				// Off screen it can take its place at once.
				x = null;
			}
		});
		watching.observe(root);
		const sizing = new ResizeObserver(request);
		sizing.observe(root);
		reduced.addEventListener("change", request);
		return () => {
			cancelAnimationFrame(frame);
			watching.disconnect();
			sizing.disconnect();
			window.removeEventListener("scroll", request);
			reduced.removeEventListener("change", request);
		};
	}, [ends]);
	return ref;
}
