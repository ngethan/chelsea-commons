import { describe, expect, it } from "vitest";
import { isApplicationStage } from "./application";

describe("isApplicationStage", () => {
	it("knows the stages and nothing else", () => {
		expect(isApplicationStage("waitlisted")).toBe(true);
		expect(isApplicationStage("hired")).toBe(false);
		expect(isApplicationStage("Accepted")).toBe(false);
	});
});
