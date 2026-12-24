import { CYCLE } from "./cycle";

/** After this long the page shows itself instead, see rebrand.css. */
export const PATIENCE = 2600;

/**
 * Decides before first paint whether the opening plays: once per visit, on the
 * /rebrand pages. Inlined as text by their layout, so it can't use anything
 * outside it.
 */
export function pickOpening(photos: readonly number[]) {
	const root = document.documentElement;
	const page = /^\/rebrand(\/(about|events))?\/?$/.test(location.pathname);
	if (!page || location.hash || scrollY > 0) return;
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	// The router reloads once when a page's script fails to load. Starting over
	// then would hold the page white well past PATIENCE.
	const [visit] = performance.getEntriesByType(
		"navigation",
	) as PerformanceNavigationTiming[];
	if (visit?.type === "reload") return;
	try {
		if (sessionStorage.getItem("cc-intro")) return;
	} catch {
		// Without storage "once" can't be kept, so it would play on every page.
		return;
	}
	root.dataset.intro = "";
	root.dataset.introAt = String(performance.now());
	// Start on these now, so they are here by the time the page can move them.
	for (const id of photos)
		Object.assign(new Image(), {
			fetchPriority: "high",
			src: `/orbit/${id}.webp`,
		});
}

export const pickOpeningScript = `(${pickOpening})(${JSON.stringify(CYCLE.map(({ id }) => id))});`;
