/** Which opening plays when the address doesn't ask for one. */
const DEFAULT = 4;
/** After this long the page shows itself instead, see styles.css. */
export const PATIENCE = 1800;

/**
 * Chooses the opening before first paint, once per visit, on public pages.
 * Inlined as text by the root route, so it can't use anything outside it.
 */
export function pickOpening(fallback: number) {
	const root = document.documentElement;
	const page = /^\/(about|events)?\/?$/.test(location.pathname);
	if (!page || location.hash || scrollY > 0) return;
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const asked = new URLSearchParams(location.search).get("intro") ?? "";
	const known = /^[1-4]$/.test(asked);
	try {
		if (!known && sessionStorage.getItem("cc-intro")) return;
	} catch {
		// Without storage "once" can't be kept, so it would play on every page.
		if (!known) return;
	}
	root.dataset.intro = known ? asked : String(fallback);
	root.dataset.introAt = String(performance.now());
}

export const pickOpeningScript = `(${pickOpening})(${DEFAULT});`;
