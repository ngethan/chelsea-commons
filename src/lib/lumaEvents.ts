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

const newYork = new Intl.DateTimeFormat("en-CA", {
	timeZone: "America/New_York",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
});

/** The day in New York, as YYYY-MM-DD, wherever the server or visitor is. */
export const todayInNewYork = (now = new Date()) => newYork.format(now);

const subscribe = () => () => {};
const LATER = "9999-12-31";

/**
 * Today. Some pages are built ahead of time and can be weeks old, so until a
 * browser knows the day this is a day no event is after: a stale page never
 * calls a finished event upcoming. A page rendered on request passes its day.
 */
export function useToday(served = LATER): string {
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

export function getDisplayEvents(): CCEvent[] {
	const events = generatedJson.events as CCEvent[];
	return events.map((event) => {
		const gallery = galleriesById[event.id];
		if (!gallery || gallery.length === 0) return event;
		return { ...event, gallery, image: gallery[0] };
	});
}
