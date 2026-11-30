import { describe, expect, it } from "vitest";
import {
	type Guest,
	SHEET_HEADERS,
	guestRows,
	sheetCsv,
	sheetTsv,
} from "./guest-sheet";

const QUESTION = "Top 3 Professional Accomplishments (Bulleted List)";

const guest = (patch: Partial<Guest> = {}): Guest => ({
	name: "Ada Byron Lovelace",
	email: "ada@example.test",
	phone: "+12125550100",
	phoneUnverified: null,
	linkedinUrl: "https://www.linkedin.com/in/ada",
	experiences: [
		{
			kind: "work",
			organizationName: "Analytical",
			name: "analytical",
			title: "Engineer",
		},
		{
			kind: "education",
			organizationName: null,
			name: "Cambridge",
			title: "BA",
		},
		{
			kind: "work",
			organizationName: null,
			name: "analytical",
			title: "Intern",
		},
		{ kind: "work", organizationName: "Babbage & Co", name: null, title: null },
		{ kind: "education", organizationName: "London", name: null, title: null },
		{ kind: "work", organizationName: "Difference", name: null, title: null },
		{ kind: "work", organizationName: "Fourth", name: null, title: null },
	],
	applications: [
		{
			submittedAt: new Date("2026-01-01"),
			createdAt: new Date("2026-03-01"),
			answers: [{ question: QUESTION, answer: "- older" }],
		},
		{
			submittedAt: new Date("2026-02-01"),
			createdAt: new Date("2026-02-01"),
			answers: [
				{ question: "Why", answer: "Because" },
				{ question: QUESTION, answer: "- Built the engine\n- Wrote notes" },
			],
		},
		{
			submittedAt: null,
			createdAt: new Date("2026-06-01"),
			answers: [{ question: QUESTION, answer: "- unsubmitted" }],
		},
	],
	...patch,
});

describe("guestRows", () => {
	it("fills the nine columns in the sheet's order", () => {
		expect(guestRows([guest()])).toEqual([
			[
				"Ada",
				"Byron Lovelace",
				"(212) 555-0100",
				"ada@example.test",
				"Cambridge",
				"Analytical, Babbage & Co, Difference",
				"Engineer",
				"https://www.linkedin.com/in/ada",
				"- Built the engine\n- Wrote notes",
			],
		]);
		expect(SHEET_HEADERS).toHaveLength(9);
	});

	it("breaks a tie on submission by when the application was made", () => {
		const [row] = guestRows([
			guest({
				applications: [
					{
						submittedAt: null,
						createdAt: new Date("2026-01-01"),
						answers: [{ question: QUESTION, answer: "first" }],
					},
					{
						submittedAt: null,
						createdAt: new Date("2026-05-01"),
						answers: [{ question: QUESTION, answer: "second" }],
					},
				],
			}),
		]);
		expect(row[8]).toBe("second");
	});

	it("leaves blanks for somebody the house knows little about", () => {
		expect(
			guestRows([
				guest({
					name: "Cher",
					email: null,
					phone: null,
					phoneUnverified: "ext 12",
					linkedinUrl: null,
					experiences: [],
					applications: [
						{
							submittedAt: new Date("2026-02-01"),
							createdAt: new Date("2026-02-01"),
							answers: [{ question: "Why", answer: "Because" }],
						},
						{
							submittedAt: new Date("2026-01-01"),
							createdAt: new Date("2026-01-01"),
							answers: [{ question: QUESTION, answer: "older" }],
						},
					],
				}),
				guest({ name: null, applications: [] }),
			]),
		).toEqual([
			["Cher", "", "ext 12", "", "", "", "", "", ""],
			[
				"",
				"",
				"(212) 555-0100",
				"ada@example.test",
				"Cambridge",
				"Analytical, Babbage & Co, Difference",
				"Engineer",
				"https://www.linkedin.com/in/ada",
				"",
			],
		]);
	});
});

describe("sheetCsv and sheetTsv", () => {
	const rows = [["Ada", 'Say "hi", ok', "+44 20 7946 0958", "- a\n- b"]];

	it("quotes what needs it and keeps formulas out", () => {
		expect(sheetCsv(rows)).toBe(
			`${SHEET_HEADERS.join(",")}\r\nAda,"Say ""hi"", ok",'+44 20 7946 0958,"'- a\n- b"`,
		);
	});

	it("pastes a multi-line cell as one cell", () => {
		expect(sheetTsv(rows)).toBe(
			`${SHEET_HEADERS.join("\t")}\nAda\t"Say ""hi"", ok"\t'+44 20 7946 0958\t"'- a\n- b"`,
		);
	});
});
