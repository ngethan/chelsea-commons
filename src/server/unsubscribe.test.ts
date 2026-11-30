import { describe, expect, it, vi } from "vitest";
import { contactFromToken } from "./unsubscribe";

describe("contactFromToken", () => {
	it("refuses anything that is not a token without asking the database", async () => {
		const select = vi.fn();
		const db = { select } as never;
		for (const bad of [
			"",
			"3f2b8c1e-4d5a-4b6c-8d7e-9f0a1b2c3d4e.abc",
			"g".repeat(64),
			"a".repeat(63),
			`${"a".repeat(64)}'`,
		])
			expect(await contactFromToken(db, bad)).toBeNull();
		expect(select).not.toHaveBeenCalled();
	});
});
