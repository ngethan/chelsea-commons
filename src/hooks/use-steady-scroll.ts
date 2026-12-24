import Lenis from "lenis";
import { useEffect } from "react";

// Pixels one wheel event may ask for. A hard flick stays readable.
const MOST = 110;

/** Gives a mouse wheel weight and a top speed. Touch and keys stay the browser's. */
export function useSteadyScroll() {
	useEffect(() => {
		const still = matchMedia("(prefers-reduced-motion: reduce)");
		let lenis: Lenis | null = null;
		function apply() {
			lenis?.destroy();
			lenis = still.matches
				? null
				: new Lenis({
						autoRaf: true,
						lerp: 0.09,
						virtualScroll: (data) => {
							data.deltaY = Math.max(-MOST, Math.min(MOST, data.deltaY));
							return true;
						},
					});
		}
		apply();
		still.addEventListener("change", apply);
		return () => {
			still.removeEventListener("change", apply);
			lenis?.destroy();
		};
	}, []);
}
