import { expect, test } from "vitest";
import { type CCEvent, splitEvents, todayInNewYork } from "./lumaEvents";

const event = (id: string, date: string, time = "7:00 PM"): CCEvent => ({
	id,
	date,
	time,
	title: id,
	location: "New York",
});
const EVENTS = [
	event("march", "2027-03-02"),
	event("evening", "2027-01-20", "8:00 PM"),
	event("noon", "2027-01-20", "12:30 PM"),
	event("morning", "2027-01-20", "9:00 AM"),
	event("fall", "2026-10-08"),
	event("winter", "2026-12-02"),
];
const split = (today: string) => {
	const { upcoming, past } = splitEvents(EVENTS, today);
	return [upcoming.map(({ id }) => id), past.map(({ id }) => id)];
};

test("several to come: soonest first, then past events most recent first", () => {
	expect(split("2026-12-24")).toEqual([
		["morning", "noon", "evening", "march"],
		["winter", "fall"],
	]);
});

test("one to come, which stays upcoming through its own day", () => {
	expect(split("2027-03-02")[0]).toEqual(["march"]);
});

test("none to come, with every event in the past", () => {
	expect(split("2027-03-03")).toEqual([
		[],
		["march", "evening", "noon", "morning", "winter", "fall"],
	]);
});

test("the day turns over at midnight in New York", () => {
	expect(todayInNewYork(new Date("2027-01-21T04:59:00Z"))).toBe("2027-01-20");
	expect(todayInNewYork(new Date("2027-01-21T05:00:00Z"))).toBe("2027-01-21");
});
