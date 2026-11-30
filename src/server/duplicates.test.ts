import { describe, expect, it } from "vitest";
import { type Mergeable, groupDuplicates, mergeFields } from "./duplicates";

function row(
	id: string,
	fields: Partial<Parameters<typeof groupDuplicates>[0][number]> = {},
) {
	return {
		id,
		name: null,
		email: null,
		phone: null,
		linkedinUrl: null,
		alternateEmails: [],
		createdAt: new Date(`2026-01-0${id.length}T00:00:00Z`),
		...fields,
	};
}

const ids = (groups: Array<{ contacts: Array<{ id: string }> }>) =>
	groups.map((g) => g.contacts.map((r) => r.id));
const reasons = (groups: Array<{ reasons: string[] }>) =>
	groups.map((g) => g.reasons);

describe("groupDuplicates", () => {
	it("pairs names that differ only by case, punctuation and spacing", () => {
		const groups = groupDuplicates(
			[
				row("a", { name: "Jane  O'Neil" }),
				row("bb", { name: "jane o neil" }),
				row("ccc", { name: "Jane Doe" }),
			],
			[],
			[],
		);
		expect(ids(groups)).toEqual([["a", "bb"]]);
	});

	it("pairs one phone number, one profile, and an address held as an alternate", () => {
		const groups = groupDuplicates(
			[
				row("a", { phone: "+12125550100" }),
				row("bb", { phone: "+12125550100" }),
				row("ccc", { email: "Old@Work.com" }),
				row("dddd", { alternateEmails: ["old@work.com"] }),
				row("eeeee", { linkedinUrl: "https://www.linkedin.com/in/sam" }),
				row("ffffff", { linkedinUrl: "https://www.linkedin.com/in/sam" }),
				row("ggggggg", { linkedinUrl: "linkedin.com/company/ramp" }),
				row("hhhhhhhh", { linkedinUrl: "linkedin.com/company/ramp" }),
			],
			[],
			[],
		);
		expect(ids(groups)).toEqual([
			["a", "bb"],
			["eeeee", "ffffff"],
			["ccc", "dddd"],
		]);
		expect(reasons(groups)).toEqual([["phone"], ["linkedin"], ["address"]]);
	});

	it("takes a fuzzy name alone at 0.7, and below it only at the same company or university", () => {
		const pair = (a: string, b: string, similarity: number, at = "") => ({
			a,
			b,
			similarity,
			sameOrganization: at === "company",
			sameUniversity: at === "university",
		});
		const groups = groupDuplicates(
			[
				row("a"),
				row("bb"),
				row("ccc"),
				row("dddd"),
				row("eeeee"),
				row("ffffff"),
			],
			[
				pair("a", "bb", 0.72),
				pair("ccc", "dddd", 0.55),
				pair("a", "ccc", 0.55, "company"),
				pair("eeeee", "ffffff", 0.6, "university"),
			],
			[],
		);
		expect(ids(groups)).toEqual([
			["a", "bb", "ccc"],
			["eeeee", "ffffff"],
		]);
		expect(reasons(groups)).toEqual([
			["similar name", "similar name, same company"],
			["similar name, same university"],
		]);
	});

	it("chains pairs into one group, oldest first, and leaves out dismissed pairs", () => {
		const groups = groupDuplicates(
			[
				row("ccc", { name: "Sam Lee", phone: "+12125550100" }),
				row("a", { name: "Sam Lee" }),
				row("bb", { phone: "+12125550100" }),
				row("dddd", { name: "Pat Kim" }),
				row("eeeee", { name: "Pat Kim" }),
			],
			[],
			[{ a: "eeeee", b: "dddd" }],
		);
		expect(ids(groups)).toEqual([["a", "bb", "ccc"]]);
	});
});

const blank: Mergeable = {
	name: null,
	email: null,
	phone: null,
	phoneUnverified: null,
	status: "prospect",
	segment: "network",
	linkedinUrl: null,
	unsubscribedAt: null,
	tags: [],
	pocs: [],
	alternateEmails: [],
	notes: null,
};

describe("mergeFields", () => {
	it("keeps the kept row's values and fills its gaps from the dropped one", () => {
		const merged = mergeFields(
			{
				...blank,
				name: "Jane Doe",
				phoneUnverified: "ask",
				notes: "Met at dinner.",
			},
			{
				...blank,
				name: "J. Doe",
				phone: "+12125550100",
				notes: "Investor.",
			},
		);
		expect(merged).toMatchObject({
			name: "Jane Doe",
			phone: "+12125550100",
			phoneUnverified: null,
			notes: "Met at dinner.\n\nInvestor.",
		});
	});

	it("unions lists without case duplicates and turns the dropped address into an alternate", () => {
		const merged = mergeFields(
			{
				...blank,
				email: "jane@new.com",
				tags: ["Advisor"],
				alternateEmails: [],
			},
			{
				...blank,
				email: "JANE@old.com",
				tags: ["advisor", "LP"],
				alternateEmails: ["jane@new.com", "j@older.com"],
			},
		);
		expect(merged.email).toBe("jane@new.com");
		expect(merged.tags).toEqual(["Advisor", "LP"]);
		expect(merged.alternateEmails).toEqual(["j@older.com", "JANE@old.com"]);
	});

	it("does not list the address it took over as an alternate as well", () => {
		const merged = mergeFields(
			{ ...blank, name: "Jane" },
			{ ...blank, email: "jane@old.com", alternateEmails: ["j@older.com"] },
		);
		expect(merged.email).toBe("jane@old.com");
		expect(merged.alternateEmails).toEqual(["j@older.com"]);
	});

	it("moves a prospect along, keeps a student a student and keeps an opt-out", () => {
		const out = new Date("2026-03-01T00:00:00Z");
		expect(
			mergeFields(
				{ ...blank, status: "prospect", segment: "network" },
				{
					...blank,
					status: "committed",
					segment: "student",
					unsubscribedAt: out,
				},
			),
		).toMatchObject({
			status: "committed",
			segment: "student",
			unsubscribedAt: out,
		});
		expect(
			mergeFields(
				{ ...blank, status: "passed", segment: "student" },
				{ ...blank, status: "committed", segment: "network" },
			),
		).toMatchObject({ status: "passed", segment: "student" });
	});
});
