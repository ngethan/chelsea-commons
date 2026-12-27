import { PHONE } from "../phone";
import { cycleSources } from "./cycle";

/** After this long the page shows itself instead, see rebrand.css. */
export const PATIENCE = 2600;

/**
 * Decides before first paint whether the opening plays: once per visit, on the
 * home page. Inlined there as text, so it can't use anything outside it. Inline
 * scripts don't run on a page reached by a link (`moved`), so Opening calls it.
 */
export function pickOpening(
	photos: { wide: string[]; phone: string[] },
	phone: string,
	moved = false,
) {
	const root = document.documentElement;
	// Also says that it has been decided, whichever way it goes.
	root.dataset.introAt = String(performance.now());
	// After a link, the scroll is still the last page's.
	if (location.hash || (scrollY > 0 && !moved)) return;
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	// The router reloads once when a page's script fails to load. Starting over
	// then would hold the page white well past PATIENCE.
	const [visit] = performance.getEntriesByType(
		"navigation",
	) as PerformanceNavigationTiming[];
	if (visit?.type === "reload" && !moved) return;
	try {
		if (sessionStorage.getItem("cc-intro")) return;
	} catch {
		// Without storage "once" can't be kept, so it would play on every load.
		return;
	}
	root.dataset.intro = "";
	// Start on these now, so they are here by the time the page can move them.
	for (const src of matchMedia(phone).matches ? photos.phone : photos.wide)
		Object.assign(new Image(), { fetchPriority: "high", src });
}

const photos = { wide: cycleSources(false), phone: cycleSources(true) };
export const pickOpeningScript = `(${pickOpening})(${JSON.stringify(photos)},${JSON.stringify(PHONE)});`;
export const pickAfterLink = () => pickOpening(photos, PHONE, true);
