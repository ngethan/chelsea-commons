import { describe, expect, it } from "vitest";
import { readableError } from "./toast";

describe("readableError", () => {
	it("reads a refused input as its issues' messages", () => {
		const zod = JSON.stringify([
			{ code: "too_small", path: ["name"], message: "A name is required." },
		]);
		expect(readableError(zod)).toBe("A name is required.");
	});

	it("leaves a sentence alone", () => {
		expect(readableError("Somebody already has that address.")).toBe(
			"Somebody already has that address.",
		);
		expect(readableError("[not json")).toBe("[not json");
		expect(readableError("[]")).toBe("[]");
	});
});
