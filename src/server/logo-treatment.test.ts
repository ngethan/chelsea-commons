import { describe, expect, it } from "vitest";
import { imageSize } from "./image-size";
import { classifyBorder, lighten, treatIcon } from "./logo-treatment";
import { type Pixels, decodePng, encodePng } from "./png";

type Rgba = [number, number, number, number];
const WHITE: Rgba = [255, 255, 255, 255];
const CREAM: Rgba = [242, 237, 230, 255];
const CLEAR: Rgba = [0, 0, 0, 0];
const INK: Rgba = [20, 20, 20, 255];
const NAVY: Rgba = [20, 30, 100, 255];
const ORANGE: Rgba = [240, 120, 20, 255];
const BRAND: Rgba = [210, 40, 60, 255];

function icon(ground: Rgba, paint: (x: number, y: number) => Rgba | null) {
	const side = 64;
	const rgba = new Uint8Array(side * side * 4);
	for (let y = 0; y < side; y++)
		for (let x = 0; x < side; x++)
			rgba.set(paint(x, y) ?? ground, (y * side + x) * 4);
	return { width: side, height: side, rgba } satisfies Pixels;
}

const box = (
	x: number,
	y: number,
	x0: number,
	y0: number,
	x1: number,
	y1: number,
) => x >= x0 && x < x1 && y >= y0 && y < y1;

const ringWithField = (x: number, y: number): Rgba | null => {
	if (box(x, y, 24, 24, 40, 40)) return WHITE;
	if (box(x, y, 16, 16, 48, 48)) return BRAND;
	return null;
};

const bars = (x: number, y: number): Rgba | null =>
	box(x, y, 16, 16, 24, 48) || box(x, y, 40, 16, 48, 48) ? INK : null;

const orangeAndO = (x: number, y: number): Rgba | null => {
	if (box(x, y, 2, 44, 22, 62)) return ORANGE;
	if (box(x, y, 42, 10, 54, 22)) return WHITE;
	if (box(x, y, 34, 2, 62, 30)) return INK;
	return null;
};

const at = (image: Pixels, x: number, y: number) => [
	...image.rgba.subarray(
		(y * image.width + x) * 4,
		(y * image.width + x) * 4 + 4,
	),
];

describe("png", () => {
	it("reads back what it wrote", () => {
		const image = icon(CLEAR, ringWithField);
		const back = decodePng(encodePng(image));
		expect(back?.width).toBe(64);
		expect(back?.rgba).toEqual(image.rgba);
	});
	it("refuses what is not a png", () => {
		expect(decodePng(new Uint8Array([1, 2, 3]))).toBeNull();
	});
});

describe("classifyBorder", () => {
	it("reads the kinds of ground", () => {
		expect(classifyBorder(icon(CLEAR, ringWithField))).toBe("transparent");
		expect(classifyBorder(icon(BRAND, () => null))).toBe("brand");
		expect(classifyBorder(icon(WHITE, ringWithField))).toBe("white");
		expect(classifyBorder(icon(CREAM, ringWithField))).toBe("white");
		expect(
			classifyBorder(icon(WHITE, (x, y) => ((x + y) % 2 ? BRAND : null))),
		).toBe("busy");
	});
});

describe("lighten", () => {
	it("flips the lightness of what is too dark, keeping its hue", () => {
		const image = icon(CLEAR, (x) => (x < 20 ? INK : x < 40 ? NAVY : ORANGE));
		const out = lighten(image);
		expect(at(out, 0, 0)).toEqual([235, 235, 235, 255]);
		expect(at(out, 30, 0)).toEqual([155, 165, 235, 255]);
		expect(at(out, 50, 0)).toEqual(ORANGE);
	});
});

describe("treatIcon", () => {
	const treat = (image: Pixels) => {
		const t = treatIcon(encodePng(image), "image/png");
		return { ...t, image: decodePng(t.bytes) as Pixels };
	};

	it("takes white off a coloured mark and keeps white the mark encloses", () => {
		const t = treat(icon(WHITE, ringWithField));
		expect(t).toMatchObject({ border: "white", style: "plain" });
		expect(t.image.width).toBe(t.image.height);
		expect(t.image.width).toBeLessThan(64);
		expect(at(t.image, 0, 0)[3]).toBe(0);
		const mid = t.image.width >> 1;
		expect(at(t.image, mid, mid)).toEqual(WHITE);
	});

	it("keeps a brand tile as it is", () => {
		const bytes = encodePng(icon(BRAND, () => null));
		expect(treatIcon(bytes, "image/png")).toMatchObject({
			bytes,
			border: "brand",
			style: "plain",
		});
	});

	it("keeps an off-white ground with a coloured mark, as a tile", () => {
		const bytes = encodePng(icon(CREAM, ringWithField));
		expect(treatIcon(bytes, "image/png")).toMatchObject({
			bytes,
			border: "white",
			style: "plain",
		});
	});

	it("takes the white corners off a brand tile and keeps the white in it", () => {
		const corner = (x: number, y: number) =>
			Math.min(x, 63 - x) < 6 && Math.min(y, 63 - y) < 6;
		const t = treat(
			icon(BRAND, (x, y) =>
				corner(x, y) || box(x, y, 16, 16, 48, 48) ? WHITE : null,
			),
		);
		expect(t.border).toBe("corners");
		expect(at(t.image, 4, 4)[3]).toBe(0);
		expect(at(t.image, 36, 36)).toEqual(WHITE);
	});

	it("keeps a transparent mark that reads on dark", () => {
		const bytes = encodePng(icon(CLEAR, ringWithField));
		expect(treatIcon(bytes, "image/png")).toMatchObject({
			bytes,
			border: "transparent",
			style: "plain",
		});
	});

	it("lightens a transparent dark mark in the image, not by CSS", () => {
		const t = treat(icon(CLEAR, bars));
		expect(t).toMatchObject({ border: "transparent", style: "plain" });
		expect(at(t.image, 20, 20)).toEqual([235, 235, 235, 255]);
		expect(at(t.image, 30, 20)[3]).toBe(0);
	});

	it("keeps a dark badge holding a light mark as it is", () => {
		const disc = (x: number, y: number) => {
			const r = Math.hypot(x - 31.5, y - 31.5);
			return r < 10 ? ORANGE : r < 24 ? NAVY : null;
		};
		const bytes = encodePng(icon(CLEAR, disc));
		expect(treatIcon(bytes, "image/png")).toMatchObject({
			bytes,
			style: "plain",
		});
	});

	it("turns a dark one-colour mark on white into a charcoal tile with the mark white", () => {
		const t = treat(icon(WHITE, bars));
		expect(t).toMatchObject({ border: "white", style: "plain" });
		expect(t.image.width).toBe(48);
		expect(at(t.image, 0, 0)).toEqual([48, 48, 48, 255]);
		expect(at(t.image, 12, 24)).toEqual(WHITE);
		expect(at(t.image, 24, 24)).toEqual([48, 48, 48, 255]);
	});

	it("gives a dark mark on cream a cream mark on a charcoal of that hue", () => {
		const t = treat(icon(CREAM, bars));
		expect(at(t.image, 0, 0)).toEqual([46, 45, 44, 255]);
		expect(at(t.image, 12, 24)).toEqual(CREAM);
	});

	it("lightens the dark part of a mixed mark and opens its counters", () => {
		const t = treat(icon(WHITE, orangeAndO));
		expect(t).toMatchObject({ border: "white", style: "plain" });
		expect(t.image.width).toBe(68);
		expect(at(t.image, 38, 18)).toEqual([235, 235, 235, 255]);
		expect(at(t.image, 50, 18)[3]).toBe(0);
		expect(at(t.image, 12, 54)).toEqual(ORANGE);
	});

	it("shows what it cannot read on a tile", () => {
		expect(treatIcon(new Uint8Array([0xff, 0xd8]), "image/jpeg")).toMatchObject(
			{ style: "tile", border: "unread", score: 1 },
		);
	});

	it("treats the ICO entry whose size it reports", () => {
		const bmp = new Uint8Array(40);
		const png = encodePng(icon(BRAND, () => null));
		const head = new Uint8Array(6 + 32);
		const view = new DataView(head.buffer);
		view.setUint16(2, 1, true);
		view.setUint16(4, 2, true);
		head.set([0, 0], 6);
		view.setUint32(6 + 8, bmp.length, true);
		view.setUint32(6 + 12, head.length, true);
		head.set([64, 64], 22);
		view.setUint32(22 + 8, png.length, true);
		view.setUint32(22 + 12, head.length + bmp.length, true);
		const ico = new Uint8Array([...head, ...bmp, ...png]);
		expect(imageSize(ico)).toMatchObject({ width: 256, type: "image/x-icon" });
		expect(treatIcon(ico, "image/x-icon")).toMatchObject({ border: "unread" });
	});
});
