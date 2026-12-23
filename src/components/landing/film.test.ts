import { expect, it } from "vitest";
import { frame, prints } from "./film";

it.each([
	[390, 844],
	[1440, 900],
])("folds all prints into twelve matching dots at %i × %i", (w, h) => {
	const frames = (p: number) =>
		Array.from({ length: prints.length + 1 }, (_, i) => frame(i, p, w, h, 0));
	const grid = frames(2.7);
	expect(new Set(grid.map(({ x, y }) => [x, y].join())).size).toBe(grid.length);
	for (const p of [0.7, 4.2]) {
		const dots = frames(p).filter((f) => f.size > 1);
		expect(dots).toHaveLength(12);
		for (const f of dots)
			expect(Math.hypot(f.x, f.y)).toBeCloseTo(Math.min(w, h) * 0.145);
	}
});
