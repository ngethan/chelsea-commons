import { describe, expect, it } from "vitest";
import {
	keyIndex,
	namesNothing,
	organizationKey,
	withAliases,
} from "./organization-key";

describe("organizationKey", () => {
	it("drops case, punctuation, spacing, accents and legal suffixes", () => {
		for (const typed of [
			"Ramp",
			"ramp.",
			" RAMP ",
			"Ramp, Inc.",
			"Ramp LLC",
			"ramp corp",
		])
			expect(organizationKey(typed)).toBe("ramp");
		expect(organizationKey("Nestlé S.A.")).toBe("nestle");
		expect(organizationKey("AT&T")).toBe(organizationKey("AT and T"));
		expect(organizationKey("Character.ai")).toBe("characterai");
	});

	it("keeps a suffix that is the whole name", () => {
		expect(organizationKey("Co")).toBe("co");
		expect(organizationKey("---")).toBe("");
	});
});

describe("namesNothing", () => {
	it("knows the answers people type when they have none", () => {
		for (const typed of [
			"",
			"N/A",
			"n.a.",
			"None",
			"TBD",
			"unknown",
			"Not sure",
		])
			expect(namesNothing(typed)).toBe(true);
		for (const typed of ["X", "Nothing Ventures Capital", "Ramp"])
			expect(namesNothing(typed)).toBe(false);
	});
});

describe("keyIndex", () => {
	it("matches names and aliases, a name beating another row's alias", () => {
		const index = keyIndex([
			{ id: "a", name: "Ramp", aliases: ["Stripe"] },
			{ id: "b", name: "Stripe", aliases: ["stripe inc"] },
		]);
		expect(index.get(organizationKey("ramp."))).toBe("a");
		expect(index.get(organizationKey("Stripe, Inc."))).toBe("b");
	});
});

describe("withAliases", () => {
	it("adds new spellings once each and never the name's own", () => {
		expect(
			withAliases({ name: "Ramp", aliases: ["ramp financial"] }, [
				"ramp.",
				"Ramp Financial",
				" Ramp Cards ",
			]),
		).toEqual(["ramp financial", "Ramp Cards"]);
	});
});
