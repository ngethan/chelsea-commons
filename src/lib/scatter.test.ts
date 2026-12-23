import { describe, expect, it } from "vitest";
import { CROWD, FINALE } from "../data/crowd";
import {
	makeRoom,
	pushIn,
	pushScale,
	scatter,
	strongestColor,
	wrap,
} from "./scatter";

const PHOTOS = [...CROWD, FINALE];
const aspects = PHOTOS.map((photo) => photo.aspect);
const large = PHOTOS.map((photo) => photo.large === true);
const DESKTOP = { w: 1440, h: 836 };
const PHONE = { w: 390, h: 780 };

describe("scatter", () => {
	it("widens the field for more photos and keeps their size", () => {
		const few = scatter(aspects, large, DESKTOP);
		const many = scatter(
			[...aspects, ...aspects],
			[...large, ...large],
			DESKTOP,
		);
		expect(many.width).toBeGreaterThan(few.width * 1.7);
		expect(many.spots[0].w).toBe(few.spots[0].w);
	});
});

describe("wrap", () => {
	it("keeps everything within half a field of the middle", () => {
		expect(wrap(60, 100)).toBe(-40);
		expect(wrap(-60, 100)).toBe(40);
		expect(wrap(1030, 100)).toBe(30);
	});
});

describe("makeRoom", () => {
	it.each([
		["desktop", DESKTOP, { w: 560, h: 210 }],
		["phone", PHONE, { w: 230, h: 175 }],
	])("keeps photos off the middle of the words on a %s", (_, screen, words) => {
		const field = scatter(aspects, large, screen);
		const sizes = field.spots.map((s, i) => ({ w: s.w, h: s.w / aspects[i] }));
		for (let camera = 0; camera < field.width; camera += 40) {
			const at = makeRoom(
				field.spots.map((s) => ({
					x: wrap(s.x - camera, field.width) * s.depth,
					y: s.y * s.depth,
				})),
				sizes,
				words,
				10,
			);
			at.forEach(({ x, y }, i) => {
				const overX = (sizes[i].w + words.w * 0.8) / 2 - Math.abs(x);
				const overY = (sizes[i].h + words.h * 0.6) / 2 - Math.abs(y);
				expect(Math.min(overX, overY)).toBeLessThanOrEqual(0);
			});
		}
	});

	it("separates two photos in the same place", () => {
		const size = { w: 100, h: 100 };
		const [a, b] = makeRoom(
			[
				{ x: 500, y: 0 },
				{ x: 520, y: 0 },
			],
			[size, size],
			{ w: 10, h: 10 },
			0,
		);
		expect(b.x - a.x).toBeCloseTo(100, 0);
	});
});

describe("pushIn", () => {
	const subject = { x: 400, y: -200 };
	const lens = { from: 300, to: 1500 };

	it("changes nothing before the scroll starts", () => {
		expect(
			pushIn({ x: 90, y: 40 }, subject, { ...lens, amount: 0 }, 1),
		).toEqual({ x: 90, y: 40, zoom: 1 });
	});

	it("ends with the subject centred and full, and its neighbour gone", () => {
		const end = { ...lens, amount: 1 };
		const boat = pushIn(subject, subject, end, 1);
		expect(boat.x).toBeCloseTo(0);
		expect(boat.y).toBeCloseTo(0);
		expect(300 * boat.zoom).toBeCloseTo(1500);
		expect(pushIn({ x: 90, y: -200 }, subject, end, 1).x).toBeCloseTo(-1550);
		expect(pushScale(300, 1500, 1)).toBeCloseTo(1500);
	});
});

describe("strongestColor", () => {
	it("prefers what sets the photo apart over skin and wood", () => {
		const skin = [210, 150, 110, 255];
		const blue = [60, 90, 150, 255];
		expect(strongestColor([...skin, ...skin, ...blue])).toBe("rgb(60 90 150)");
	});

	it("darkens a light color until white text reads on it", () => {
		const [r, g, b] = (strongestColor([120, 255, 160, 255]).match(/\d+/g) ?? [])
			.map(Number)
			.map((v) => ((v / 255 + 0.055) / 1.055) ** 2.4);
		const contrast = 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
		expect(contrast).toBeGreaterThan(4.5);
	});
});
