import { describe, expect, it } from "vitest";
import {
	formatPhone,
	optionalPhone,
	phonePair,
	phonePatch,
	readPhone,
} from "./phone";

describe("readPhone", () => {
	it("reads ten digits, or eleven starting with 1, as American", () => {
		for (const typed of [
			"(212) 555-0100",
			"212-555-0100",
			"212.555.0100",
			"2125550100",
			"1 212 555 0100",
			"12125550100",
			"+1 (212) 555-0100",
		])
			expect(readPhone(typed)).toBe("+12125550100");
	});

	it("reads a number with its country code", () => {
		expect(readPhone("+44 20 7946 0958")).toBe("+442079460958");
		expect(readPhone("+91 98765 43210")).toBe("+919876543210");
	});

	it("is null for anything that is not a valid number", () => {
		for (const typed of [
			null,
			"",
			"n/a",
			"call me",
			"555-0100",
			"12",
			"212555010",
			"21255501000000",
			"+1 012 555 0100",
		])
			expect(readPhone(typed)).toBeNull();
	});
});

describe("formatPhone", () => {
	it("prints a home number nationally and anything else internationally", () => {
		expect(formatPhone("+12125550100")).toBe("(212) 555-0100");
		expect(formatPhone("+442079460958")).toBe("+44 20 7946 0958");
		expect(formatPhone(null)).toBe("");
	});
});

describe("optionalPhone", () => {
	it("is E.164, null for blank, and an error for text that does not read", () => {
		expect(optionalPhone.parse("212 555 0100")).toBe("+12125550100");
		expect(optionalPhone.parse("  ")).toBeNull();
		const bad = optionalPhone.safeParse("ext 4");
		expect(bad.success).toBe(false);
		expect(bad.error?.issues[0]?.message).toBe("That is not a phone number.");
	});
});

describe("phonePatch", () => {
	const none = { phone: null, phoneUnverified: null };
	const read = { e164: "+12125550100", typed: "(212) 555-0100" };
	const unread = { e164: null, typed: "call me" };

	it("fills an empty phone with the number, and replaces unverified text", () => {
		expect(phonePatch(none, read)).toEqual({
			phone: "+12125550100",
			phoneUnverified: null,
		});
		expect(phonePatch({ ...none, phoneUnverified: "old" }, read)).toEqual({
			phone: "+12125550100",
			phoneUnverified: null,
		});
	});

	it("keeps text that does not read only where there is nothing", () => {
		expect(phonePatch(none, unread)).toEqual({ phoneUnverified: "call me" });
		expect(phonePatch({ ...none, phoneUnverified: "old" }, unread)).toEqual({});
		expect(phonePatch({ ...none, phone: "+12125550199" }, read)).toEqual({});
	});
});

describe("phonePair", () => {
	it("keeps one half of the pair, never both", () => {
		expect(
			phonePair({ e164: "+12125550100", typed: "(212) 555-0100" }),
		).toEqual({ phone: "+12125550100", phoneUnverified: null });
		expect(phonePair({ e164: null, typed: "call me" })).toEqual({
			phone: null,
			phoneUnverified: "call me",
		});
	});
});
