import { generatedAt } from "../data/luma-events.generated.json";
import { type CCEvent, getDisplayEvents, useToday } from "../lib/lumaEvents";
import eventPhotos from "./event-photos.json";

const filmed: Record<string, string[]> = eventPhotos;

/** "7:30 PM" as minutes, so events on one day sort by the clock. */
function minutes(time: string) {
	const [, hour, minute, half] = /(\d+):(\d+) (AM|PM)/.exec(time) ?? [];
	return (+hour % 12) * 60 + +minute + (half === "PM" ? 720 : 0) || 0;
}

/**
 * The past list, most recent first, and what may still be upcoming, soonest
 * first. A page can be viewed long after it was built, so an event that was
 * upcoming at the build is in both, and `useListing` shows it in one.
 */
export function listEvents(events: CCEvent[], builtAt: string) {
	const past = [...events].sort(
		(a, b) => b.date.localeCompare(a.date) || minutes(b.time) - minutes(a.time),
	);
	// A day of slack, for visitors whose date is behind the build's.
	const since = new Date(Date.parse(builtAt) - 864e5).toISOString();
	const upcoming = past.filter((e) => e.date >= since.slice(0, 10)).reverse();
	return { past, upcoming };
}

export const { past, upcoming } = listEvents(
	getDisplayEvents().map((event) => {
		// The new design's film version of each photo.
		const gallery = filmed[event.id];
		return gallery ? { ...event, gallery, image: gallery[0] } : event;
	}),
	generatedAt,
);

/**
 * What doesn't fit in a list of the first three. As days pass, each event moves
 * up into that list on the day after the one three places ahead of it.
 */
export function afterThree(upcoming: CCEvent[]) {
	return upcoming
		.slice(3)
		.map((event, i) => ({ event, waits: upcoming[i].date }));
}

/** Props that show an element only until, or only after, an event's day. */
export function useListing() {
	const today = useToday();
	return {
		today,
		until: (date = "") => ({
			"data-until": date,
			hidden: date < today,
			// The script below may have changed it already.
			suppressHydrationWarning: true,
		}),
		after: (date: string) => ({
			"data-after": date,
			hidden: date >= today,
			suppressHydrationWarning: true,
		}),
	};
}

/**
 * Does what `useListing` does before the page is painted, so nothing moves when
 * it loads. Inlined as text, so it can't use anything outside it.
 */
export function listForToday() {
	const now = new Date();
	const two = (n: number) => String(n).padStart(2, "0");
	const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
	for (const el of document.querySelectorAll<HTMLElement>("[data-until]"))
		el.hidden = (el.dataset.until ?? "") < today;
	for (const el of document.querySelectorAll<HTMLElement>("[data-after]"))
		el.hidden = (el.dataset.after ?? "") >= today;
}
