import { icoImage } from "./png";

export const MAX_IMAGE = 1_000_000;
export const MIN_SMALL_SIDE = 32;
const MIN_SIDE = 64;
const SVG_SIDE = 256;

export type Picture = {
	width: number;
	height: number;
	type: string;
	ext: string;
};

export const attr = (tag: string, name: string) =>
	tag
		.match(
			new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"),
		)
		?.slice(2)
		.find((v) => v !== undefined) ?? null;

export function imageSize(bytes: Uint8Array): Picture | null {
	const b = bytes;
	const u16 = (i: number) => (b[i] << 8) | b[i + 1];
	const le16 = (i: number) => b[i] | (b[i + 1] << 8);
	const u32 = (i: number) =>
		((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
	if (b.length >= 24 && u32(0) === 0x89504e47 && u32(12) === 0x49484452)
		return { width: u32(16), height: u32(20), type: "image/png", ext: "png" };
	if (b.length >= 10 && b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46)
		return { width: le16(6), height: le16(8), type: "image/gif", ext: "gif" };
	if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
		let i = 2;
		while (i + 9 < b.length) {
			if (b[i] !== 0xff) return null;
			const marker = b[i + 1];
			if (
				marker >= 0xc0 &&
				marker <= 0xcf &&
				![0xc4, 0xc8, 0xcc].includes(marker)
			)
				return {
					width: u16(i + 7),
					height: u16(i + 5),
					type: "image/jpeg",
					ext: "jpg",
				};
			i += 2 + u16(i + 2);
		}
		return null;
	}
	if (
		b.length >= 30 &&
		String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
		String.fromCharCode(...b.slice(8, 12)) === "WEBP"
	) {
		const chunk = String.fromCharCode(...b.slice(12, 16));
		const webp = { type: "image/webp", ext: "webp" };
		if (chunk === "VP8X")
			return {
				width: 1 + (b[24] | (b[25] << 8) | (b[26] << 16)),
				height: 1 + (b[27] | (b[28] << 8) | (b[29] << 16)),
				...webp,
			};
		if (chunk === "VP8 ")
			return { width: le16(26) & 0x3fff, height: le16(28) & 0x3fff, ...webp };
		if (chunk === "VP8L") {
			const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
			return {
				width: 1 + (bits & 0x3fff),
				height: 1 + ((bits >> 14) & 0x3fff),
				...webp,
			};
		}
		return null;
	}
	const ico = icoImage(b);
	if (ico)
		return {
			width: ico.side,
			height: ico.side,
			type: "image/x-icon",
			ext: "ico",
		};
	const head = new TextDecoder().decode(b.slice(0, 4096));
	const svg = head.match(/<svg\b[^>]*>/i)?.[0];
	if (svg) {
		const view = attr(svg, "viewBox")
			?.trim()
			.split(/[\s,]+/)
			.map(Number);
		const [w, h] =
			view?.length === 4
				? [view[2], view[3]]
				: [
						Number.parseFloat(attr(svg, "width") ?? ""),
						Number.parseFloat(attr(svg, "height") ?? ""),
					];
		return w > 0 && w === h
			? {
					width: SVG_SIDE,
					height: SVG_SIDE,
					type: "image/svg+xml",
					ext: "svg",
				}
			: null;
	}
	return null;
}

export function usable(
	picture: Picture | null,
	min = MIN_SIDE,
): picture is Picture {
	if (!picture) return false;
	const { width, height } = picture;
	return (
		Math.min(width, height) >= min &&
		Math.abs(width - height) <= Math.max(width, height) * 0.05
	);
}
