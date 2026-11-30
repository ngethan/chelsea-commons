import { describe, expect, it } from "vitest";
import {
	type Ticks,
	pagedSelectionOf,
	selectionTarget,
	sortOf,
	sortersOf,
	toggled,
} from "./list";

const rows = (...ids: string[]) => ids.map((id) => ({ id }));

describe("toggled", () => {
	it("toggles one id at a time", () => {
		expect([...toggled(new Set(["a"]), "a")]).toEqual([]);
		expect([...toggled(new Set(["a"]), "b")]).toEqual(["a", "b"]);
	});
});

describe("sortersOf", () => {
	it("keys each sortable column by its id", () => {
		const sorters = sortersOf<{ n: number }>([
			{ id: "name", head: "Name", skeleton: "text", cell: () => null },
			{
				id: "n",
				head: "N",
				width: 80,
				skeleton: "number",
				sort: (row) => row.n,
				cell: () => null,
			},
		]);
		expect(Object.keys(sorters)).toEqual(["n"]);
		expect(sorters.n({ n: 3 })).toBe(3);
	});
});

describe("a selection on a paged list", () => {
	const filter = { q: "ada" };
	const ticks = (all: boolean, ...ids: string[]): Ticks<typeof filter> => ({
		all,
		ids: new Set(ids),
		filter,
		shape: "",
	});

	it("by id, counts and acts on the ticked rows among those loaded", () => {
		const t = ticks(false, "a", "z");
		expect(pagedSelectionOf(t, rows("a", "b"), 5)).toEqual({
			count: 1,
			all: false,
		});
		expect(selectionTarget(t, rows("a", "b"), 5)).toEqual({ ids: ["a"] });
	});

	it("all is the server's count less the unticked, and sends the filter to act", () => {
		const t = ticks(true, "b");
		expect(pagedSelectionOf(t, rows("a", "b"), 5)).toEqual({
			count: 4,
			all: false,
		});
		expect(pagedSelectionOf(ticks(true), rows("a", "b"), 5)).toEqual({
			count: 5,
			all: true,
		});
		expect(selectionTarget(t, rows("a", "b"), 5)).toEqual({
			filter: { q: "ada" },
			except: ["b"],
		});
	});

	it("all over a list held whole sends the ids", () => {
		expect(selectionTarget(ticks(true, "b"), rows("a", "b", "c"), 3)).toEqual({
			ids: ["a", "c"],
		});
	});

	it("is never all for nothing", () => {
		expect(pagedSelectionOf(ticks(true), rows(), 0)).toEqual({
			count: 0,
			all: false,
		});
	});
});

describe("sortOf", () => {
	it("passes a sort on a key the server sorts by and drops any other", () => {
		const keys = ["n", "m"] as const;
		expect(sortOf({ key: "n", dir: "asc" }, keys)).toEqual({
			key: "n",
			dir: "asc",
		});
		expect(sortOf({ key: "name", dir: "asc" }, keys)).toBeNull();
		expect(sortOf(null, keys)).toBeNull();
	});
});
