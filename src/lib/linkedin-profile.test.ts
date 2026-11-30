import { describe, expect, it } from "vitest";
import {
	entriesOf,
	linkedinDate,
	outcomeOf,
	photoOf,
	profileOf,
} from "./linkedin-profile";

const profile = {
	publicIdentifier: "ada-example",
	firstName: "Ada",
	lastName: "Example",
	photo: "https://media.example.test/photo.jpg?e=1&t=x",
	experience: [
		{
			companyId: "111",
			companyName: "Acme Robotics",
			position: "Engineer",
			startDate: "Sep 2021",
			endDate: "Present",
		},
		{
			companyId: "222",
			companyName: "Widget Co",
			position: "Intern",
			startDate: "Jun 2020",
			endDate: "Aug 2020",
		},
		{
			companyId: null,
			companyName: "Backwards Ltd",
			position: "Analyst",
			startDate: "2019",
			endDate: "2018",
		},
		{ companyName: "", position: "", startDate: "", endDate: "" },
	],
	education: [
		{
			school: "Example University",
			degree: "Bachelor of Arts - BA",
			fieldOfStudy: "Economics",
			startDate: "2016",
			endDate: "2020",
		},
		{ school: "Night School", degree: "", fieldOfStudy: "", startDate: "" },
	],
};

const response = (output: unknown, status = 200) => ({
	status,
	body: { output, provider: "AnyAPI", costUsd: 0.0029, items: 1 },
});

describe("outcomeOf", () => {
	it("reads the provider's own not-found signal", () => {
		expect(
			outcomeOf(response({ found: false, data: null, reason: "not_found" })),
		).toBe("not_found");
	});

	it("never reads an empty profile as not found", () => {
		expect(
			outcomeOf(
				response({
					found: true,
					data: { ...profile, experience: [], education: [] },
				}),
			),
		).toBe("empty");
	});

	it("is found when there is history", () => {
		expect(outcomeOf(response({ found: true, data: profile }))).toBe("found");
	});

	it("is an error for a refusal, another reason, or an unknown shape", () => {
		expect(outcomeOf(response(null, 429))).toBe("error");
		expect(outcomeOf({ status: 0, body: "TimeoutError" })).toBe("error");
		expect(
			outcomeOf(response({ found: false, data: null, reason: "busy" })),
		).toBe("error");
		expect(outcomeOf(response({ found: true, data: { name: "x" } }))).toBe(
			"error",
		);
	});
});

describe("linkedinDate", () => {
	it("turns LinkedIn's dates into a year or a year and month", () => {
		expect(linkedinDate("Sep 2021")).toBe("2021-09");
		expect(linkedinDate("Jan 2020")).toBe("2020-01");
		expect(linkedinDate("2016")).toBe("2016");
		expect(linkedinDate("Present")).toBeNull();
		expect(linkedinDate("")).toBeNull();
		expect(linkedinDate(null)).toBeNull();
		expect(linkedinDate("Foo 2020")).toBeNull();
	});
});

describe("entriesOf", () => {
	it("makes work and education entries, dropping what reads as nothing", () => {
		const found = profileOf(response({ found: true, data: profile }).body);
		expect(found).not.toBeNull();
		expect(entriesOf(found ?? {})).toEqual([
			{
				kind: "work",
				organizationId: null,
				name: "Acme Robotics",
				title: "Engineer",
				startOn: "2021-09",
				endOn: null,
			},
			{
				kind: "work",
				organizationId: null,
				name: "Widget Co",
				title: "Intern",
				startOn: "2020-06",
				endOn: "2020-08",
			},
			{
				kind: "work",
				organizationId: null,
				name: "Backwards Ltd",
				title: "Analyst",
				startOn: null,
				endOn: null,
			},
			{
				kind: "education",
				organizationId: null,
				name: "Example University",
				title: "Bachelor of Arts - BA, Economics",
				startOn: "2016",
				endOn: "2020",
			},
			{
				kind: "education",
				organizationId: null,
				name: "Night School",
				title: null,
				startOn: null,
				endOn: null,
			},
		]);
	});

	it("takes only an https photo", () => {
		expect(photoOf(profile)).toBe(profile.photo);
		expect(photoOf({ photo: "http://x.test/a.jpg" })).toBeNull();
		expect(photoOf({})).toBeNull();
	});
});
