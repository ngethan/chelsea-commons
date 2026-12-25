import { expect, test } from "vitest";
import { afterThree, listEvents } from "./listing";

const event = (id: string, date: string, time: string) => ({
	id,
	date,
	time,
	title: id,
	location: "New York",
});
const events = [
	event("evening", "2026-12-20", "7:00 PM"),
	event("old", "2026-06-02", "6:30 PM"),
	event("late", "2026-12-20", "10:30 PM"),
	event("next year", "2027-01-05", "12:15 PM"),
	event("morning", "2026-12-20", "10:00 AM"),
	event("recent", "2026-12-02", "8:00 PM"),
];
const ids = (list: { id: string }[]) => list.map(({ id }) => id);

test("past events run most recent first, by day and then by the clock", () => {
	expect(ids(listEvents(events, "2027-02-01T12:00:00Z").past)).toEqual([
		"next year",
		"late",
		"evening",
		"morning",
		"recent",
		"old",
	]);
});

test("upcoming events run soonest first", () => {
	expect(ids(listEvents(events, "2026-12-10T12:00:00Z").upcoming)).toEqual([
		"morning",
		"evening",
		"late",
		"next year",
	]);
});

test("an event today is still upcoming when the build's UTC date is tomorrow", () => {
	const { upcoming } = listEvents(events, "2027-01-06T02:00:00Z");
	expect(ids(upcoming)).toEqual(["next year"]);
});

test("nothing upcoming makes an empty list", () => {
	expect(listEvents(events, "2027-02-01T12:00:00Z").upcoming).toEqual([]);
});

test("only upcoming events past the first three wait below, whatever the day", () => {
	const upcoming = [
		event("a", "2027-01-05", "7:00 PM"),
		event("b", "2027-01-05", "9:00 PM"),
		event("c", "2027-01-08", "7:00 PM"),
		event("d", "2027-01-09", "7:00 PM"),
		event("e", "2027-01-12", "7:00 PM"),
	];
	const below = (today: string) =>
		ids(
			afterThree(upcoming)
				.filter(({ waits }) => waits >= today)
				.map(({ event }) => event),
		);
	expect(below("2027-01-05")).toEqual(["d", "e"]);
	expect(below("2027-01-06")).toEqual([]);
	expect(ids(afterThree(upcoming.slice(0, 4)).map((e) => e.event))).toEqual([
		"d",
	]);
	expect(afterThree(upcoming.slice(0, 3))).toEqual([]);
	expect(afterThree([])).toEqual([]);
});
