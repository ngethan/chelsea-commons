import { describe, expect, it } from "vitest";
import {
	cycleDates,
	experienceFields,
	experiencePhase,
	formatRange,
} from "./experience";

describe("cycleDates", () => {
	it("reads a season and a year as the months it covers", () => {
		expect(cycleDates("Summer 2026")).toEqual({
			startOn: "2026-06",
			endOn: "2026-08",
		});
		expect(cycleDates("fall 2026")).toEqual({
			startOn: "2026-09",
			endOn: "2026-12",
		});
		expect(cycleDates("2027 Spring")).toEqual({
			startOn: "2027-03",
			endOn: "2027-05",
		});
		expect(cycleDates("Winter '27")).toEqual({
			startOn: "2027-01",
			endOn: "2027-03",
		});
		expect(cycleDates("Autumn 2026")).toEqual(cycleDates("Fall 2026"));
	});

	it("is null for a cycle that does not read as one", () => {
		for (const cycle of [
			"2026",
			"Summer",
			"Cohort 3",
			"Summer 2026 batch 2",
			"Summer 202",
			"Q3 2026",
		])
			expect(cycleDates(cycle)).toBeNull();
	});
});

describe("experiencePhase", () => {
	const today = "2026-11";
	it("is incoming, current or past by the dates, each at its own precision", () => {
		expect(
			experiencePhase({ startOn: "2027-06", endOn: "2027-08" }, today),
		).toBe("incoming");
		expect(
			experiencePhase({ startOn: "2026-09", endOn: "2026-12" }, today),
		).toBe("current");
		expect(
			experiencePhase({ startOn: "2026-06", endOn: "2026-08" }, today),
		).toBe("past");
		expect(experiencePhase({ startOn: "2020", endOn: null }, today)).toBe(
			"current",
		);
		expect(experiencePhase({ startOn: "2025", endOn: "2026" }, today)).toBe(
			"current",
		);
		expect(experiencePhase({ startOn: "2027", endOn: null }, today)).toBe(
			"incoming",
		);
	});

	it("says nothing about an undated entry", () => {
		expect(experiencePhase({ startOn: null, endOn: null }, today)).toBeNull();
	});
});

describe("formatRange", () => {
	it("prints months, years and an open end", () => {
		expect(formatRange("2026-06", "2026-08")).toBe("Jun 2026 – Aug 2026");
		expect(formatRange("2022", "2026")).toBe("2022 – 2026");
		expect(formatRange("2024-09", null)).toBe("Sep 2024 – Present");
		expect(formatRange(null, "2025-05")).toBe("May 2025");
		expect(formatRange(null, null)).toBe("");
	});
});

describe("experienceFields", () => {
	it("needs somewhere or something, and an end that is not before the start", () => {
		expect(experienceFields.safeParse({ kind: "work" }).success).toBe(false);
		expect(
			experienceFields.safeParse({ kind: "work", title: "Intern" }).success,
		).toBe(true);
		expect(
			experienceFields.safeParse({
				kind: "education",
				name: "Stanford",
				startOn: "2026-09",
				endOn: "2026",
			}).success,
		).toBe(true);
		expect(
			experienceFields.safeParse({
				kind: "work",
				title: "Intern",
				startOn: "2026-09",
				endOn: "2026-06",
			}).success,
		).toBe(false);
		expect(
			experienceFields.safeParse({
				kind: "work",
				title: "Intern",
				startOn: "2026-13",
			}).success,
		).toBe(false);
	});
});
