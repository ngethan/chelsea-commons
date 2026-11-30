import { describe, expect, it } from "vitest";
import { rebase } from "./use-record-draft";

type Org = { name: string; domain: string; notes: string };
const org = (over: Partial<Org> = {}): Org => ({
	name: "Analytical",
	domain: "",
	notes: "",
	...over,
});

describe("rebase", () => {
	it("takes the record when there is no form yet", () => {
		expect(rebase(null, org())).toEqual({ seed: org(), draft: org() });
	});

	it("replaces an untouched form with the record", () => {
		const form = { seed: org(), draft: org() };
		const next = org({ domain: "analytical.co" });
		expect(rebase(form, next)).toEqual({ seed: next, draft: next });
	});

	it("keeps what is being typed and fills in the rest", () => {
		const form = { seed: org(), draft: org({ notes: "Met at dinner" }) };
		const next = rebase(form, org({ domain: "analytical.co" }));
		expect(next.draft).toEqual(
			org({ domain: "analytical.co", notes: "Met at dinner" }),
		);
		expect(next.seed).toEqual(org({ domain: "analytical.co" }));
	});

	it("fills in what the provisional copy could not know", () => {
		const form = { seed: org(), draft: org({ name: "Analytical Engine" }) };
		const next = rebase(form, org({ notes: "Standing context" }));
		expect(next.draft).toEqual(
			org({ name: "Analytical Engine", notes: "Standing context" }),
		);
	});

	it("compares lists by value", () => {
		const form = { seed: { tags: ["a"] }, draft: { tags: ["a"] } };
		expect(rebase(form, { tags: ["a", "b"] }).draft).toEqual({
			tags: ["a", "b"],
		});
	});
});
