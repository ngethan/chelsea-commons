import { describe, expect, it } from "vitest";
import {
	EMPTY_FILTER,
	type RecipientFilter,
	fillMergeFields,
	renderCampaign,
	sameFilter,
} from "./campaign";

const base = {
	subject: "Hello {{first_name}}",
	body: "Hi {{ first_name }},\n\nDinner is Thursday.\nBring a friend.",
	name: "Ada Lovelace",
	unsubscribeUrl: "https://chelseacommons.co/unsubscribe/abc.def",
};

describe("merge field", () => {
	it("is the first word of the name", () => {
		expect(fillMergeFields("Hi {{first_name}},", "  Ada  Lovelace ")).toBe(
			"Hi Ada,",
		);
	});

	it("falls back to 'there' with no name", () => {
		expect(fillMergeFields("Hi {{first_name}},", null)).toBe("Hi there,");
		expect(fillMergeFields("Hi {{FIRST_NAME}},", "   ")).toBe("Hi there,");
	});

	it("fills every occurrence and leaves other braces alone", () => {
		expect(
			fillMergeFields("{{first_name}} and {{first_name}} {{last_name}}", "Ada"),
		).toBe("Ada and Ada {{last_name}}");
	});

	it("puts a name in as written, dollar signs and all", () => {
		expect(fillMergeFields("Hi {{first_name}},", "$$& $1")).toBe("Hi $$&,");
		expect(fillMergeFields("Hi {{first_name}},", "$&")).toBe("Hi $&,");
	});
});

describe("renderCampaign", () => {
	it("fills the subject and the body", () => {
		const email = renderCampaign(base);
		expect(email.subject).toBe("Hello Ada");
		expect(email.text).toBe(
			"Hi Ada,\n\nDinner is Thursday.\nBring a friend.\n\n--\nUnsubscribe: https://chelseacommons.co/unsubscribe/abc.def",
		);
	});

	it("is unstyled HTML in the shape Gmail's compose box writes", () => {
		expect(renderCampaign(base).html).toBe(
			'<div dir="ltr"><div>Hi Ada,</div><br><div>Dinner is Thursday.<br>Bring a friend.</div><br><div>--</div><div><a href="https://chelseacommons.co/unsubscribe/abc.def">Unsubscribe</a></div></div>',
		);
	});

	it("escapes what was typed", () => {
		const { html } = renderCampaign({ ...base, body: "a <b> & c" });
		expect(html).toContain("<div>a &lt;b&gt; &amp; c</div>");
	});

	it("carries the postal line only when there is one", () => {
		const withPostal = renderCampaign({ ...base, postalAddress: "PO Box 1" });
		expect(withPostal.text.endsWith("abc.def\nPO Box 1")).toBe(true);
		expect(withPostal.html).toContain("<div>PO Box 1</div>");
		expect(renderCampaign({ ...base, postalAddress: " " }).text).not.toMatch(
			/def\n/,
		);
	});
});

describe("sameFilter", () => {
	it("ignores order and missing keys", () => {
		const a = { ...EMPTY_FILTER, tags: ["a", "b"] };
		expect(sameFilter(a, { ...EMPTY_FILTER, tags: ["b", "a"] })).toBe(true);
		expect(sameFilter(EMPTY_FILTER, {} as RecipientFilter)).toBe(true);
		expect(sameFilter(a, EMPTY_FILTER)).toBe(false);
	});
});
