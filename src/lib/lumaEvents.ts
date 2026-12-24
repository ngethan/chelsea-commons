import { useSyncExternalStore } from "react";
import galleriesJson from "../data/event-galleries.generated.json";
import generatedJson from "../data/luma-events.generated.json";

export interface CCEventHost {
	name: string;
	avatar?: string;
	username?: string | null;
}

export interface CCEvent {
	id: string;
	title: string;
	date: string;
	time: string;
	endTime?: string;
	location: string;
	address?: string;
	description?: string;
	image?: string;
	rsvpUrl?: string;
	lumaEventApiId?: string;
	lumaCalendarEventApiId?: string;
	hosts?: CCEventHost[];
	gallery?: string[];
}

const galleriesById = galleriesJson.galleries as Record<string, string[]>;

function localDateStr(): string {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const BUILD_DAY = generatedJson.generatedAt.slice(0, 10);
const subscribe = () => () => {};

/** The visitor's own day, from the day of the build. Only /rebrand uses it. */
export function useToday(): string {
	return useSyncExternalStore(subscribe, localDateStr, () => BUILD_DAY);
}

const newYork = new Intl.DateTimeFormat("en-CA", {
	timeZone: "America/New_York",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** The day in New York, as YYYY-MM-DD, wherever the server or visitor is. */
export const todayInNewYork = (now = new Date()) => newYork.format(now);

/**
 * Today in New York, in the visitor's browser. `served` is the day the page was
 * rendered, which it starts from: a cached page can be from the day before.
 */
export function useNewYorkToday(served: string): string {
	return useSyncExternalStore(
		subscribe,
		() => todayInNewYork(),
		() => served,
	);
}

export function shortDate(day: string): string {
	return new Date(`${day}T12:00:00Z`).toLocaleDateString("en-US", {
		month: "short",
		day: "numeric",
		timeZone: "UTC",
	});
}

export const isUpcoming = (event: CCEvent, today: string) =>
	event.date >= today;

/** The day and start of an event, as text that sorts in time order. */
function startOf({ date, time }: CCEvent) {
	const [, hour, minute, half] = /(\d+):(\d+) ([AP])M/.exec(time) ?? [];
	const hours = (Number(hour ?? 0) % 12) + (half === "P" ? 12 : 0);
	return `${date} ${String(hours).padStart(2, "0")}:${minute ?? "00"}`;
}

/** Events still to come, soonest first, and past ones, most recent first. */
export function splitEvents(events: CCEvent[], today: string) {
	const sorted = [...events].sort((a, b) =>
		startOf(a).localeCompare(startOf(b)),
	);
	return {
		upcoming: sorted.filter((event) => isUpcoming(event, today)),
		past: sorted.filter((event) => !isUpcoming(event, today)).reverse(),
	};
}

export function getDisplayEvents(): CCEvent[] {
	const events = generatedJson.events as CCEvent[];
	return events.map((event) => {
		const gallery = galleriesById[event.id];
		if (!gallery || gallery.length === 0) return event;
		return { ...event, gallery, image: gallery[0] };
	});
}
