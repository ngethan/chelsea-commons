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

export function useToday(): string {
	return useSyncExternalStore(subscribe, localDateStr, () => BUILD_DAY);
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
