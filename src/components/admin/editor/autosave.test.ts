import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Pending, createAutosave } from "./autosave";

const doc = (text: string) => ({
	type: "doc" as const,
	content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

describe("createAutosave", () => {
	beforeEach(() => vi.useFakeTimers());
	afterEach(() => vi.useRealTimers());

	it("saves the last document once the typing stops", async () => {
		const saves: Pending[] = [];
		const autosave = createAutosave(
			async (p) => saves.push(p),
			() => {},
			2000,
		);

		autosave.change({ id: "a", doc: doc("H") });
		autosave.change({ id: "a", doc: doc("Hi") });
		await vi.advanceTimersByTimeAsync(1999);
		expect(saves).toEqual([]);

		await vi.advanceTimersByTimeAsync(1);
		expect(saves).toEqual([{ id: "a", doc: doc("Hi") }]);
		expect(autosave.isSaved()).toBe(true);
	});

	it("sends what is waiting on flush, without waiting for the timer", async () => {
		const saves: Pending[] = [];
		const autosave = createAutosave(
			async (p) => saves.push(p),
			() => {},
		);

		autosave.change({ id: "a", doc: doc("Hello") });
		await autosave.flush();
		expect(saves).toEqual([{ id: "a", doc: doc("Hello") }]);

		await vi.advanceTimersByTimeAsync(5000);
		expect(saves).toHaveLength(1);
	});

	it("keeps a document whose save failed, and flush says so", async () => {
		const save = vi
			.fn<(p: Pending) => Promise<unknown>>()
			.mockRejectedValueOnce(new Error("offline"))
			.mockResolvedValue(undefined);
		const autosave = createAutosave(save, () => {});

		autosave.change({ id: "a", doc: doc("Hello") });
		await expect(autosave.flush()).rejects.toThrow("offline");
		expect(autosave.isSaved()).toBe(false);

		await autosave.flush();
		expect(save).toHaveBeenLastCalledWith({ id: "a", doc: doc("Hello") });
		expect(autosave.isSaved()).toBe(true);
	});

	it("resolves a second flush only after the save the first one started", async () => {
		let finish = () => {};
		const order: string[] = [];
		const autosave = createAutosave(
			(p) =>
				new Promise<void>((resolve) => {
					finish = () => {
						order.push(`saved ${p.id}`);
						resolve();
					};
				}),
			() => {},
		);

		autosave.change({ id: "a", doc: doc("Hello") });
		const first = autosave.flush();
		const second = autosave.flush().then(() => order.push("second done"));
		await vi.advanceTimersByTimeAsync(0);
		finish();
		await Promise.all([first, second]);
		expect(order).toEqual(["saved a", "second done"]);
	});
});
