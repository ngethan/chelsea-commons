import { describe, expect, it } from "vitest";
import {
	applicationChange,
	buildRows,
	chunkByPerson,
	fillEmpty,
	guessMapping,
	latestByEmail,
	parseTable,
} from "./application-import";

const FORM_HEADERS = [
	"Timestamp",
	"First Name",
	"Last Name",
	"Phone Number",
	"Email Address",
	"University",
	"Incoming Company",
	"Intern Role",
	"LinkedIn URL",
	"Top 3 Professional Accomplishments (Bulleted List)",
	"Fun Fact - We want to hear about who you are!!",
	"When are you coming to NYC?",
	"Questions or Other Comments :)",
];

describe("parseTable", () => {
	it("reads quoted commas, doubled quotes and newlines in a CSV", () => {
		const csv =
			'Name,Accomplishments\r\nAda,"- Built a ""compiler""\n- Shipped, twice"\r\n';
		expect(parseTable(csv)).toEqual([
			["Name", "Accomplishments"],
			["Ada", '- Built a "compiler"\n- Shipped, twice'],
		]);
	});

	it("reads a Sheets paste as tabs and keeps commas in cells", () => {
		const tsv = 'Name\tCompany\nAda\tAcme, Inc\nBo\t"Multi\nline"';
		expect(parseTable(tsv)).toEqual([
			["Name", "Company"],
			["Ada", "Acme, Inc"],
			["Bo", "Multi\nline"],
		]);
	});

	it("decides on commas when the only tab is inside a quoted header", () => {
		expect(parseTable('"A\tB",C\n1,2')).toEqual([
			["A\tB", "C"],
			["1", "2"],
		]);
	});

	it("drops blank rows and a byte order mark", () => {
		expect(parseTable("﻿a,b\n\n,\n1,2\n")).toEqual([
			["a", "b"],
			["1", "2"],
		]);
	});
});

describe("guessMapping", () => {
	it("maps the house form's headers", () => {
		expect(guessMapping(FORM_HEADERS)).toEqual([
			"submittedAt",
			"firstName",
			"lastName",
			"phone",
			"email",
			"university",
			"organization",
			"title",
			"linkedinUrl",
			"answer",
			"answer",
			"answer",
			"answer",
		]);
	});

	it("gives a field to the first column only, and ignores blank headers", () => {
		expect(guessMapping(["E-mail", "Email", "", "School"])).toEqual([
			"email",
			"answer",
			"ignore",
			"university",
		]);
	});
});

describe("buildRows", () => {
	const table = [
		FORM_HEADERS,
		[
			"1/15/2027 14:23:11",
			"Ada",
			"Lovelace",
			"555-0100",
			"Ada@Example.com ",
			"Stanford",
			"Acme",
			"SWE Intern",
			"linkedin.com/in/ada",
			"- one\n- two",
			"",
			"June",
			"",
		],
		[
			"1/16/2027 9:00:00",
			"No",
			"Address",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
		],
		[
			"1/17/2027 9:00:00",
			"Bad",
			"Address",
			"",
			"not-an-email",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
			"",
		],
	];

	it("turns contact columns into fields and the rest into answers", () => {
		const { rows, skipped } = buildRows(table, guessMapping(FORM_HEADERS));
		expect(rows).toEqual([
			{
				row: 2,
				email: "ada@example.com",
				name: "Ada Lovelace",
				phone: "555-0100",
				university: "Stanford",
				linkedinUrl: "linkedin.com/in/ada",
				organization: "Acme",
				title: "SWE Intern",
				submittedAt: new Date("1/15/2027 14:23:11"),
				answers: [
					{
						question: "Top 3 Professional Accomplishments (Bulleted List)",
						answer: "- one\n- two",
					},
					{ question: "When are you coming to NYC?", answer: "June" },
				],
			},
		]);
		expect(skipped).toEqual([
			{ row: 3, reason: "No email" },
			{ row: 4, reason: "Unreadable email: not-an-email" },
		]);
	});

	it("follows a corrected mapping", () => {
		const mapping = guessMapping(FORM_HEADERS);
		mapping[6] = "answer";
		mapping[9] = "ignore";
		const [row] = buildRows(table, mapping).rows;
		expect(row.organization).toBeNull();
		expect(row.answers).toEqual([
			{ question: "Incoming Company", answer: "Acme" },
			{ question: "When are you coming to NYC?", answer: "June" },
		]);
	});

	it("keeps the later submission from one address", () => {
		const { rows, skipped } = buildRows(
			[
				["Timestamp", "Email", "Why"],
				["1/20/2027 10:00", "a@x.com", "second"],
				["1/10/2027 10:00", "A@x.com", "first"],
				["", "b@x.com", "one"],
				["", "b@x.com", "two"],
			],
			["submittedAt", "email", "answer"],
		);
		expect(rows.map((r) => [r.email, r.answers[0].answer])).toEqual([
			["a@x.com", "second"],
			["b@x.com", "two"],
		]);
		expect(skipped).toEqual([
			{ row: 3, reason: "Submitted again later" },
			{ row: 4, reason: "Submitted again later" },
		]);
	});

	it("keeps a timestamp it cannot read as an answer", () => {
		const [row] = buildRows(
			[
				["Timestamp", "Email"],
				["sometime in june", "a@x.com"],
			],
			["submittedAt", "email"],
		).rows;
		expect(row.submittedAt).toBeNull();
		expect(row.answers).toEqual([
			{ question: "Timestamp", answer: "sometime in june" },
		]);
	});

	it("keeps answers in the sheet's column order, an unread timestamp too", () => {
		const [row] = buildRows(
			[
				["Email", "Something you built", "Timestamp", "Why?"],
				["a@x.com", "A loom", "sometime in june", "People"],
			],
			["email", "answer", "submittedAt", "answer"],
		).rows;
		expect(row.answers.map((a) => a.question)).toEqual([
			"Something you built",
			"Timestamp",
			"Why?",
		]);
	});
});

describe("latestByEmail", () => {
	it("prefers the later timestamp over the later position", () => {
		const late = { email: "a@x.com", submittedAt: new Date("2027-02-01") };
		const early = { email: "a@x.com", submittedAt: new Date("2027-01-01") };
		expect(latestByEmail([late, early])).toEqual({
			kept: [late],
			dropped: [early],
		});
	});
});

describe("fillEmpty", () => {
	const blank = { name: null, linkedinUrl: null };

	it("never overwrites what somebody typed", () => {
		expect(
			fillEmpty(
				{ ...blank, name: "Ada L." },
				{
					name: "Ada Lovelace",
					linkedinUrl: "https://www.linkedin.com/in/ada",
				},
			),
		).toEqual({ linkedinUrl: "https://www.linkedin.com/in/ada" });
	});

	it("treats a blank string on file as empty", () => {
		expect(
			fillEmpty({ ...blank, name: "  " }, { ...blank, name: "Ada" }),
		).toEqual({ name: "Ada" });
	});
});

describe("applicationChange", () => {
	const at = new Date("2027-01-15T14:23:11Z");

	const a = { question: "a", answer: "1" };
	const b = { question: "b", answer: "2" };

	it("is unchanged for the same submission, updated when the order moved", () => {
		expect(
			applicationChange(
				{ answers: [a, b], submittedAt: new Date(at) },
				{ answers: [{ ...a }, { ...b }], submittedAt: at },
			),
		).toBe("unchanged");
		expect(
			applicationChange(
				{ answers: [a, b], submittedAt: at },
				{ answers: [b, a], submittedAt: at },
			),
		).toBe("updated");
	});

	it("is updated when an answer or the timestamp moved, new when absent", () => {
		expect(
			applicationChange(
				{ answers: [a], submittedAt: at },
				{ answers: [{ question: "a", answer: "edited" }], submittedAt: at },
			),
		).toBe("updated");
		expect(
			applicationChange(
				{ answers: [], submittedAt: null },
				{ answers: [], submittedAt: at },
			),
		).toBe("updated");
		expect(applicationChange(undefined, { answers: [], submittedAt: at })).toBe(
			"new",
		);
	});
});

describe("chunkByPerson", () => {
	const row = (email: string, linkedinUrl: string | null = null) => ({
		email,
		linkedinUrl,
	});

	it("never splits one profile under two addresses across chunks", () => {
		const rows = [
			row("a@x.com"),
			row("b@x.com", "linkedin.com/in/bee"),
			row("c@x.com"),
			row("b@y.com", "https://www.linkedin.com/in/Bee/"),
		];
		expect(chunkByPerson(rows, 2).map((c) => c.map((r) => r.email))).toEqual([
			["a@x.com"],
			["b@x.com", "b@y.com"],
			["c@x.com"],
		]);
	});

	it("fills each chunk up to its size", () => {
		const rows = ["a", "b", "c", "d", "e"].map((n) => row(`${n}@x.com`));
		expect(chunkByPerson(rows, 2).map((c) => c.length)).toEqual([2, 2, 1]);
	});
});
