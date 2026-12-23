import { describe, expect, it } from "vitest";
import {
	type Frame,
	type PhotoCell,
	type Placed,
	coverCrop,
	isPhoto,
	layoutCrowd,
	openRows,
	openUp,
	planFor,
	spring,
	stepSpring,
} from "./crowd";

const SCREENS = {
	laptop: { w: 1440, h: 836, type: 170, words: [600, 350, 640], you: 288 },
	phone: { w: 390, h: 780, type: 83, words: [285, 165, 300], you: 179 },
};

function crowdOn(screen: keyof typeof SCREENS, open = 1) {
	const { w, h, type, words, you } = SCREENS[screen];
	const frame: Frame = {
		area: { x: 0, y: 64, w, h },
		gap: 4,
		typeHeight: type,
		wordWidths: { Ambition: words[0], loves: words[1], company: words[2] },
		you: { w: you, h: 112 },
	};
	const { rows, spots } = openRows(planFor(w, h));
	spots.forEach(({ row, index, spot }, photo) => {
		const cell: PhotoCell = {
			photo,
			weight: spot.weight,
			open: spring(open),
			lean: spring(1),
			age: 9,
		};
		rows[row].cells.splice(index, 0, cell);
		rows[row].open = spring(open);
	});
	return { rows, frame };
}

const overlapping = (tiles: Placed[]) =>
	tiles.flatMap((a, i) =>
		tiles
			.slice(i + 1)
			.filter(
				(b) =>
					Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0.01 &&
					Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0.01,
			)
			.map((b) => [a.cell, b.cell]),
	);

describe.each(["laptop", "phone"] as const)("the crowd on a %s", (screen) => {
	it("fills the area edge to edge with nobody overlapping", () => {
		const { rows, frame } = crowdOn(screen);
		const tiles = layoutCrowd(rows, frame, 1);
		const { x, y, w, h } = frame.area;
		expect(overlapping(tiles)).toEqual([]);
		expect(Math.min(...tiles.map((t) => t.y))).toBeCloseTo(y);
		expect(Math.max(...tiles.map((t) => t.y + t.h))).toBeCloseTo(y + h);
		for (let row = 0; row < rows.length; row++) {
			const inRow = tiles.filter((t) => t.row === row);
			expect(Math.min(...inRow.map((t) => t.x))).toBeCloseTo(x);
			expect(Math.max(...inRow.map((t) => t.x + t.w))).toBeCloseTo(x + w);
		}
	});

	it("makes room when somebody leans in", () => {
		const { rows, frame } = crowdOn(screen);
		const before = layoutCrowd(rows, frame, 1);
		const front = before.find((t) => isPhoto(t.cell) && t.row === 0) as Placed;
		(front.cell as PhotoCell).lean.x = 2.3;
		rows[0].lean.x = 1.5;
		const after = layoutCrowd(rows, frame, 1);
		const now = after.find((t) => t.cell === front.cell) as Placed;
		expect(now.w).toBeGreaterThan(front.w);
		expect(now.h).toBeGreaterThan(front.h);
		expect(overlapping(after)).toEqual([]);
	});

	it("keeps the words centred and on screen before anyone arrives", () => {
		const { rows, frame } = crowdOn(screen, 0);
		const words = layoutCrowd(rows, frame, 0).filter(
			(t) => typeof t.cell === "string" && t.cell !== "you",
		);
		expect(words).toHaveLength(3);
		const company = words.find((t) => t.cell === "company") as Placed;
		expect(company.x + company.w / 2).toBeCloseTo(frame.area.w / 2);
	});

	it("opens one photo to the full screen and pushes the rest off it", () => {
		const { rows, frame } = crowdOn(screen);
		const tiles = layoutCrowd(rows, frame, 1);
		const target = tiles.filter((t) => isPhoto(t.cell)).at(-2) as Placed;
		const full = { x: 0, y: 0, w: frame.area.w, h: 900 };
		const half = openUp(tiles, target, full, 0.5);
		expect(overlapping(half)).toEqual([]);
		const done = openUp(tiles, target, full, 1);
		expect(done.find((t) => t.cell === target.cell)).toMatchObject(full);
		expect(overlapping(done)).toEqual([]);
	});
});

it("crops around the focus point without leaving the image", () => {
	const image = { width: 200, height: 100 };
	expect(coverCrop(image, { w: 50, h: 100 }, [0.5, 0.5])).toEqual({
		x: 75,
		y: 0,
		w: 50,
		h: 100,
	});
	expect(coverCrop(image, { w: 50, h: 100 }, [0, 0.5]).x).toBe(0);
	expect(coverCrop(image, { w: 50, h: 100 }, [1, 0.5]).x).toBe(150);
});

it("springs settle on their target at 30 frames a second", () => {
	const s = spring(0, 1);
	for (let i = 0; i < 120; i++) stepSpring(s, 1 / 60, 7.5, 0.84);
	expect(s.x).toBeCloseTo(1, 3);
});
