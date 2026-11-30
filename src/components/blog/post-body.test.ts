import { describe, expect, it } from "vitest";
import { headingsOf } from "./post-body";

const heading = (level: number, ...text: string[]) => ({
	type: "heading",
	attrs: { level },
	content: text.map((t) => ({ type: "text", text: t })),
});

describe("headingsOf", () => {
	it("lists the h1s and h2s with the anchors the page gives them", () => {
		expect(
			headingsOf({
				type: "doc",
				content: [
					heading(1, "What we've ", "done"),
					heading(3, "Not listed"),
					heading(2, "Café's next step"),
					heading(2),
				],
			}),
		).toEqual([
			{ id: "what-we-ve-done", text: "What we've done", level: 1 },
			{ id: "caf-s-next-step", text: "Café's next step", level: 2 },
		]);
	});

	it("has nothing for a missing document", () => {
		expect(headingsOf(null)).toEqual([]);
	});
});
