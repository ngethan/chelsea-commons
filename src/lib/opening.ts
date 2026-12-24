// The home page's opening plays once per visit. `data-opening` on <html> holds
// where it is, so the headline can wait before React has started.
const root = () => document.documentElement;

/**
 * Runs before the first paint, as a string in the page. The headline never
 * waits on the photos: after 1.6 seconds the rest of it comes in regardless.
 */
export const OPENING_SCRIPT = `
(function() {
	try {
		if (sessionStorage.getItem('opened') || scrollY || location.hash || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		sessionStorage.setItem('opened', '1');
		var page = document.documentElement;
		page.dataset.opening = 'alone';
		setTimeout(function() {
			if (page.dataset.opening === 'alone') page.dataset.opening = 'crowd';
		}, 1600);
	} catch (e) {}
})();`;

export const isOpening = () => root().dataset.opening === "alone";

export function startCrowd() {
	root().dataset.opening = "crowd";
}

/** Somebody wants to get on with it. The same move, over in a moment. */
export function hurryOpening() {
	root().dataset.opening = "hurry";
}

export function finishOpening() {
	delete root().dataset.opening;
}
