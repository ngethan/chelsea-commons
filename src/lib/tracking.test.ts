import { describe, expect, it, vi } from "vitest";

const values = vi.fn();
const limit = vi.fn();
vi.mock("@/db", () => ({
	db: () => ({
		insert: () => ({ values }),
		select: () => ({
			from: () => ({ innerJoin: () => ({ where: () => ({ limit }) }) }),
		}),
	}),
}));

const { recordClick, resolveRef } = await import("./tracking");

describe("resolveRef", () => {
	it("answers no post when the database fails, so the link is a 404 and not a 500", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		limit.mockRejectedValueOnce(new Error("connection reset"));
		await expect(resolveRef("abc")).resolves.toBeNull();
		expect(error).toHaveBeenCalledWith(
			"[tracking] failed to resolve link",
			expect.any(Error),
		);
		error.mockRestore();
	});

	it("answers the slug the ref points at", async () => {
		limit.mockResolvedValueOnce([{ slug: "march" }]);
		expect(await resolveRef("abc")).toBe("march");
	});
});

describe("recordClick", () => {
	it("stores the hit with its user agent and address", async () => {
		values.mockResolvedValueOnce(undefined);
		await recordClick(
			"abc",
			new Request("https://example.test/u/abc", {
				headers: {
					"user-agent": "Safari",
					"x-forwarded-for": "1.2.3.4, 5.6.7.8",
				},
			}),
		);
		expect(values).toHaveBeenLastCalledWith({
			ref: "abc",
			kind: "click",
			userAgent: "Safari",
			ip: "1.2.3.4",
		});
	});

	it("never throws, so a failed insert still lets the reader through", async () => {
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		values.mockRejectedValueOnce(new Error("connection reset"));
		await expect(
			recordClick("abc", new Request("https://example.test/u/abc")),
		).resolves.toBeUndefined();
		expect(error).toHaveBeenCalled();
		error.mockRestore();
	});
});
