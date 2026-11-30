import { describe, expect, it } from "vitest";
import {
	type ImportSummary,
	type NameAnswers,
	type OnFile,
	addSummary,
	decide,
	entriesOf,
} from "./import-plan";

const SUMMER = { startOn: "2026-06", endOn: "2026-08" };
const SOURCE = { program: "House", cycle: "Summer 2026" };

const answers = (
	names: Record<string, Array<{ id: string; name: string; isNew?: boolean }>>,
	unanswered: string[] = [],
): NameAnswers => ({
	names: new Map(
		Object.entries(names).map(([text, named]) => [
			text,
			named.map((n) => ({ isNew: false, ...n })),
		]),
	),
	unanswered: new Set(unanswered),
});

const onFile = (fields: Partial<OnFile>): OnFile => ({
	id: "entry-1",
	contactId: "ada",
	kind: "work",
	organizationId: null,
	name: null,
	title: null,
	startOn: null,
	endOn: null,
	program: null,
	cycle: null,
	...fields,
});

describe("entriesOf", () => {
	it("makes the first of several companies incoming and dated, the rest past and bare", () => {
		const named = answers({
			"Loom and Mill": [
				{ id: "loom", name: "Loom" },
				{ id: "mill", name: "Mill", isNew: true },
			],
		});
		expect(entriesOf("work", "Loom and Mill", "Intern", named, SUMMER)).toEqual(
			[
				{
					kind: "work",
					cell: "Loom and Mill",
					key: "org:loom",
					organizationId: "loom",
					name: null,
					title: "Intern",
					startOn: "2026-06",
					endOn: "2026-08",
					incoming: true,
				},
				{
					kind: "work",
					cell: "Loom and Mill",
					key: "org:mill",
					organizationId: "mill",
					name: null,
					title: null,
					startOn: null,
					endOn: null,
					incoming: false,
				},
			],
		);
	});

	it("keeps the typed text on a single match, and the text alone when nothing matched", () => {
		const named = answers({ Ramp: [{ id: "ramp", name: "Ramp Inc" }] }, [
			"Nowhere Co",
		]);
		expect(
			entriesOf("work", " Ramp ", null, named, null).map((e) => [
				e.organizationId,
				e.name,
			]),
		).toEqual([["ramp", "Ramp"]]);
		expect(
			entriesOf("work", "Nowhere Co", null, named, null).map((e) => [
				e.key,
				e.organizationId,
				e.name,
			]),
		).toEqual([["text:nowhere co", null, "Nowhere Co"]]);
	});

	it("files a role with no company, and nothing for a non-answer with no role", () => {
		expect(
			entriesOf("work", "N/A", "Founder", answers({}), null).map((e) => [
				e.name,
				e.title,
			]),
		).toEqual([[null, "Founder"]]);
		expect(entriesOf("work", "N/A", null, answers({}), null)).toEqual([]);
	});

	it("files one entry when a cell names the same company twice", () => {
		const named = answers({
			"Ramp, ramp": [
				{ id: "ramp", name: "Ramp" },
				{ id: "ramp", name: "Ramp" },
			],
		});
		expect(entriesOf("work", "Ramp, ramp", null, named, null)).toHaveLength(1);
	});
});

describe("decide", () => {
	const [ramp] = entriesOf(
		"work",
		"Ramp",
		"Intern",
		answers({ Ramp: [{ id: "ramp", name: "Ramp" }] }),
		SUMMER,
	);

	it("adds an entry nobody has", () => {
		expect(decide(ramp, [], SOURCE)).toEqual({ do: "add" });
	});

	it("does nothing when this cycle already filed it", () => {
		expect(
			decide(
				ramp,
				[onFile({ organizationId: "ramp", title: "intern", ...SOURCE })],
				SOURCE,
			),
		).toBeNull();
	});

	it("dates an undated entry at the same place and title instead of adding", () => {
		expect(
			decide(
				ramp,
				[onFile({ id: "bare", organizationId: "ramp", title: "Intern" })],
				SOURCE,
			),
		).toEqual({ do: "date", id: "bare" });
	});

	it("links the text this cycle kept when it was not checked", () => {
		expect(
			decide(
				ramp,
				[onFile({ id: "typed", name: "ramp", title: "Intern", ...SOURCE })],
				SOURCE,
			),
		).toEqual({ do: "link", id: "typed" });
	});

	it("adds a new cycle beside an earlier one", () => {
		expect(
			decide(
				ramp,
				[
					onFile({
						organizationId: "ramp",
						title: "Intern",
						program: "House",
						cycle: "Summer 2025",
					}),
				],
				SOURCE,
			),
		).toEqual({ do: "add" });
	});

	it("adds a past company or a school only when nobody has it", () => {
		const school = entriesOf(
			"education",
			"Penn",
			null,
			answers({ Penn: [{ id: "penn", name: "Penn" }] }),
			null,
		)[0];
		expect(
			decide(
				school,
				[onFile({ kind: "education", organizationId: "penn" })],
				SOURCE,
			),
		).toBeNull();
		expect(decide(school, [], SOURCE)).toEqual({ do: "add" });
	});
});

describe("addSummary", () => {
	const empty: ImportSummary = {
		created: 0,
		matched: 0,
		byLinkedin: 0,
		conflicts: 0,
		repeats: 0,
		applications: { new: 0, updated: 0, unchanged: 0 },
		experiences: { added: 0, dated: 0, linked: 0 },
		companies: { matched: [], created: [], nothing: 0, unchecked: 0 },
		universities: { matched: [], created: [], nothing: 0, unchecked: 0 },
		filled: 0,
		phones: [],
	};

	it("sums the counts and counts a company once across chunks, matched over created", () => {
		const a = {
			...empty,
			created: 2,
			experiences: { added: 1, dated: 0, linked: 0 },
			companies: { matched: [], created: ["Ramp"], nothing: 1, unchecked: 0 },
			phones: [{ row: 2, value: "call me" }],
		};
		const b = {
			...empty,
			created: 1,
			experiences: { added: 2, dated: 1, linked: 0 },
			companies: {
				matched: ["ramp."],
				created: ["Loom", "loom"],
				nothing: 0,
				unchecked: 2,
			},
			phones: [{ row: 140, value: "later" }],
		};
		expect(addSummary(a, b)).toEqual({
			...empty,
			created: 3,
			experiences: { added: 3, dated: 1, linked: 0 },
			companies: {
				matched: ["ramp."],
				created: ["Loom"],
				nothing: 1,
				unchecked: 2,
			},
			phones: [
				{ row: 2, value: "call me" },
				{ row: 140, value: "later" },
			],
		});
	});
});
