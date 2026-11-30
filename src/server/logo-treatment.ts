import type { LogoStyle } from "@/lib/organization-kind";
import { type Pixels, decodePng, encodePng, icoImage } from "./png";

export type { LogoStyle };
export type Border = "transparent" | "brand" | "white" | "corners" | "busy";

export type Treated = {
	bytes: Uint8Array;
	type: string;
	style: LogoStyle;
	border: Border | "unread";
	score: number;
};

type Rgb = [number, number, number];

export const BEST = 3;

const WHITE_TOLERANCE = 28;
const FLOOD_TOLERANCE = 18;
const SOFT_EDGE = 96;
const SOME_DARK = 0.1;
const MOSTLY_DARK = 0.8;
const TILE_SHADE = 0.19;

const GROUND_ALPHA = 32;
const DRAWN_ALPHA = 16;
const INK_ALPHA = 128;

const CLEAR_RING = 0.4;
const NEAR_GROUND = 24;
const EVEN_RING = 0.9;
const SOME_WHITE = 0.1;
const CORNER_REACH = 0.35;
const LARGE_HOLE = 0.15;
const DARK_RIM = 0.9;
const MIN_EDGE_ALPHA = 0.05;
const BADGE_SOLID = 0.6;
const BADGE_FULL = 0.75;
const BADGE_LIGHT_FULL = 0.05;
const BADGE_LIGHT = 0.2;
const MIN_VISIBLE = 0.04;
const TRIM_MARGIN = 1.12;
const TILE_MARGIN = 1.5;

function borderPixels({ width, height }: Pixels): number[] {
	const out: number[] = [];
	for (let x = 0; x < width; x++) out.push(x, (height - 1) * width + x);
	for (let y = 1; y < height - 1; y++)
		out.push(y * width, y * width + width - 1);
	return out;
}

const off = (p: Uint8Array, i: number, [r, g, b]: Rgb) =>
	Math.max(
		Math.abs(p[i * 4] - r),
		Math.abs(p[i * 4 + 1] - g),
		Math.abs(p[i * 4 + 2] - b),
	);

const WHITE: Rgb = [255, 255, 255];

const SURFACE = 0.0137;
const LINEAR = Array.from({ length: 256 }, (_, v) => {
	const c = v / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const DARK_LUMINANCE = 2.5 * (SURFACE + 0.05) - 0.05;
const isDark = (p: Uint8Array, i: number) =>
	0.2126 * LINEAR[p[i * 4]] +
		0.7152 * LINEAR[p[i * 4 + 1]] +
		0.0722 * LINEAR[p[i * 4 + 2]] <
	DARK_LUMINANCE;

const opaqueRing = (image: Pixels) =>
	borderPixels(image).filter((i) => image.rgba[i * 4 + 3] >= GROUND_ALPHA);

export function groundOf(image: Pixels): Rgb {
	const ring = opaqueRing(image);
	const channel = (c: number) =>
		ring.map((i) => image.rgba[i * 4 + c]).sort((a, b) => a - b)[
			ring.length >> 1
		] ?? 255;
	return [channel(0), channel(1), channel(2)];
}

export function classifyBorder(image: Pixels): Border {
	const ring = borderPixels(image);
	const opaque = opaqueRing(image);
	if (opaque.length <= ring.length * CLEAR_RING) return "transparent";
	const { rgba } = image;
	const median = groundOf(image);
	const near = opaque.filter((i) => off(rgba, i, median) <= NEAR_GROUND).length;
	if (near < opaque.length * EVEN_RING) {
		const white = opaque.filter((i) => off(rgba, i, WHITE) <= WHITE_TOLERANCE);
		if (white.length < opaque.length * SOME_WHITE) return "brand";
		const { width, height } = image;
		const reach = Math.max(width, height) * CORNER_REACH;
		const nearCorner = (i: number) => {
			const [x, y] = [i % width, Math.floor(i / width)];
			return (
				Math.min(x, width - 1 - x) < reach &&
				Math.min(y, height - 1 - y) < reach
			);
		};
		return white.every(nearCorner) ? "corners" : "busy";
	}
	return median.every((m) => m >= 255 - WHITE_TOLERANCE) ? "white" : "brand";
}

export function removeWhite(
	image: Pixels,
	ground: Rgb = WHITE,
	{ holes = true, darkHoles = false } = {},
): Pixels {
	const { width, height } = image;
	const rgba = new Uint8Array(image.rgba);
	const gone = new Uint8Array(width * height);
	const neighbours = (i: number) => {
		const x = i % width;
		return [
			x > 0 ? i - 1 : -1,
			x < width - 1 ? i + 1 : -1,
			i - width,
			i + width,
		].filter((j) => j >= 0 && j < gone.length);
	};
	const fill = (seeds: number[], mark: Uint8Array) => {
		const region = [...seeds];
		for (const i of seeds) mark[i] = 1;
		for (let k = 0; k < region.length; k++)
			for (const j of neighbours(region[k])) {
				if (mark[j] || off(rgba, j, ground) > FLOOD_TOLERANCE) continue;
				mark[j] = 1;
				region.push(j);
			}
		return region;
	};
	fill(
		borderPixels(image).filter(
			(i) =>
				off(rgba, i, ground) <= FLOOD_TOLERANCE ||
				rgba[i * 4 + 3] < GROUND_ALPHA,
		),
		gone,
	);
	const darkAround = (region: number[], inside: Uint8Array) => {
		let edge = 0;
		let dark = 0;
		for (const i of region)
			for (const j of neighbours(i)) {
				if (inside[j]) continue;
				edge++;
				const k = j + (j - i);
				if (
					isDark(rgba, j) ||
					(k >= 0 && k < gone.length && !inside[k] && isDark(rgba, k))
				)
					dark++;
			}
		return edge > 0 && dark >= edge * DARK_RIM;
	};
	if (holes || darkHoles) {
		const seen = new Uint8Array(gone);
		const inside = new Uint8Array(gone.length);
		for (let i = 0; i < seen.length; i++) {
			if (seen[i] || off(rgba, i, ground) > FLOOD_TOLERANCE) continue;
			const region = fill([i], inside);
			if (
				(holes && region.length > gone.length * LARGE_HOLE) ||
				(darkHoles && darkAround(region, inside))
			)
				for (const j of region) gone[j] = 1;
			for (const j of region) {
				seen[j] = 1;
				inside[j] = 0;
			}
		}
	}
	for (let i = 0; i < gone.length; i++) {
		if (gone[i]) {
			rgba[i * 4 + 3] = 0;
			continue;
		}
		const d = off(rgba, i, ground);
		if (d >= SOFT_EDGE || !neighbours(i).some((j) => gone[j])) continue;
		const a = Math.max(d / SOFT_EDGE, MIN_EDGE_ALPHA);
		for (let c = 0; c < 3; c++) {
			const v = (rgba[i * 4 + c] - ground[c] * (1 - a)) / a;
			rgba[i * 4 + c] = Math.max(0, Math.min(255, Math.round(v)));
		}
		rgba[i * 4 + 3] = Math.round(rgba[i * 4 + 3] * a);
	}
	return { width, height, rgba };
}

export function trimToSquare(
	image: Pixels,
	margin = TRIM_MARGIN,
): Pixels | null {
	const { width, height, rgba } = image;
	let [x0, y0, x1, y1] = [width, height, -1, -1];
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++)
			if (rgba[(y * width + x) * 4 + 3] > DRAWN_ALPHA) {
				x0 = Math.min(x0, x);
				y0 = Math.min(y0, y);
				x1 = Math.max(x1, x);
				y1 = Math.max(y1, y);
			}
	if (x1 < 0) return null;
	const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
	const side = Math.ceil(Math.max(w, h) * margin);
	const out = new Uint8Array(side * side * 4);
	const [ox, oy] = [(side - w) >> 1, (side - h) >> 1];
	for (let y = 0; y < h; y++)
		out.set(
			rgba.subarray(
				((y0 + y) * width + x0) * 4,
				((y0 + y) * width + x1 + 1) * 4,
			),
			((oy + y) * side + ox) * 4,
		);
	return { width: side, height: side, rgba: out };
}

export function lighten(image: Pixels): Pixels {
	const rgba = new Uint8Array(image.rgba);
	for (let i = 0; i < rgba.length >> 2; i++) {
		if (!rgba[i * 4 + 3] || !isDark(rgba, i)) continue;
		const [r, g, b] = rgba.subarray(i * 4, i * 4 + 3);
		const shift = Math.max(0, 255 - Math.max(r, g, b) - Math.min(r, g, b));
		for (let c = 0; c < 3; c++) rgba[i * 4 + c] += shift;
	}
	return { ...image, rgba };
}

function reversed(image: Pixels, ground: Rgb): Pixels {
	const rgba = new Uint8Array(image.rgba.length);
	for (let i = 0; i < rgba.length >> 2; i++) {
		const a = image.rgba[i * 4 + 3] / 255;
		const dark = isDark(image.rgba, i);
		for (let c = 0; c < 3; c++)
			rgba[i * 4 + c] = Math.round(
				(dark ? ground[c] : image.rgba[i * 4 + c]) * a +
					ground[c] * TILE_SHADE * (1 - a),
			);
		rgba[i * 4 + 3] = 255;
	}
	return { ...image, rgba };
}

export function inkOf({ width, height, rgba }: Pixels) {
	let opaque = 0;
	let dark = 0;
	let white = 0;
	let [x0, y0, x1, y1] = [width, height, -1, -1];
	for (let i = 0; i < width * height; i++) {
		if (rgba[i * 4 + 3] < INK_ALPHA) continue;
		opaque++;
		const [x, y] = [i % width, Math.floor(i / width)];
		x0 = Math.min(x0, x);
		y0 = Math.min(y0, y);
		x1 = Math.max(x1, x);
		y1 = Math.max(y1, y);
		if (isDark(rgba, i)) dark++;
		else if (off(rgba, i, WHITE) <= WHITE_TOLERANCE) white++;
	}
	const solid = opaque / ((x1 - x0 + 1) * (y1 - y0 + 1));
	const light = (opaque - dark) / Math.max(1, opaque);
	return {
		dark: dark / Math.max(1, opaque - white),
		badge:
			solid >= BADGE_SOLID &&
			light >= (solid >= BADGE_FULL ? BADGE_LIGHT_FULL : BADGE_LIGHT),
	};
}

const visible = (image: Pixels) => {
	let n = 0;
	for (let i = 3; i < image.rgba.length; i += 4)
		if (image.rgba[i] > DRAWN_ALPHA) n++;
	return n / (image.width * image.height);
};

export function treatIcon(bytes: Uint8Array, type: string): Treated {
	const png =
		type === "image/png"
			? bytes
			: type === "image/x-icon"
				? (icoImage(bytes)?.image ?? null)
				: null;
	const image = png ? decodePng(png) : null;
	if (!image) {
		const svg = type === "image/svg+xml";
		return {
			bytes,
			type,
			style: svg ? "plain" : "tile",
			border: "unread",
			score: svg ? 2 : 1,
		};
	}
	const border = classifyBorder(image);
	const keep = { bytes, type, border };
	const made = (pixels: Pixels, score: number): Treated => ({
		bytes: encodePng(pixels),
		type: "image/png",
		border,
		style: "plain",
		score,
	});
	if (border === "brand") return { ...keep, style: "plain", score: BEST };
	if (border === "busy") return { ...keep, style: "tile", score: 1 };
	if (border === "transparent") {
		const ink = inkOf(image);
		if (ink.dark < SOME_DARK || ink.badge)
			return { ...keep, style: "plain", score: BEST };
		return made(lighten(image), BEST);
	}
	const holes = border === "white";
	const ground = holes ? groundOf(image) : WHITE;
	const cut = trimToSquare(removeWhite(image, ground, { holes }));
	if (!cut || visible(cut) < MIN_VISIBLE)
		return { ...keep, style: "tile", score: 1 };
	const ink = inkOf(cut);
	const mono = !ink.badge && ink.dark >= MOSTLY_DARK;
	const open = () => removeWhite(image, ground, { holes, darkHoles: holes });
	if (mono)
		return made(reversed(trimToSquare(open(), TILE_MARGIN) ?? cut, ground), 2);
	if (Math.min(...ground) < 255 - FLOOD_TOLERANCE)
		return { ...keep, style: "plain", score: BEST };
	if (ink.dark < SOME_DARK || ink.badge) return made(cut, 2);
	return made(trimToSquare(lighten(open())) ?? cut, 2);
}
