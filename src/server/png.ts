import { crc32, deflateSync, inflateSync } from "node:zlib";

export type Pixels = { width: number; height: number; rgba: Uint8Array };

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

export function decodePng(bytes: Uint8Array): Pixels | null {
	try {
		return decode(bytes);
	} catch {
		return null;
	}
}

function decode(b: Uint8Array): Pixels | null {
	if (!SIGNATURE.every((v, i) => b[i] === v)) return null;
	const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
	let width = 0;
	let height = 0;
	let depth = 0;
	let type = 0;
	let palette: Uint8Array | null = null;
	let alphas: Uint8Array | null = null;
	const data: Uint8Array[] = [];
	for (let at = 8; at + 8 <= b.length; ) {
		const length = view.getUint32(at);
		const name = String.fromCharCode(...b.subarray(at + 4, at + 8));
		const body = b.subarray(at + 8, at + 8 + length);
		if (name === "IHDR") {
			width = view.getUint32(at + 8);
			height = view.getUint32(at + 12);
			depth = body[8];
			type = body[9];
			if (body[12] !== 0) return null;
		} else if (name === "PLTE") palette = body;
		else if (name === "tRNS") alphas = body;
		else if (name === "IDAT") data.push(body);
		else if (name === "IEND") break;
		at += 12 + length;
	}
	const channels = CHANNELS[type];
	if (!width || !height || !channels || width * height > 4_000_000) return null;

	const raw = inflateSync(Buffer.concat(data));
	const bitsPerPixel = channels * depth;
	const stride = Math.ceil((width * bitsPerPixel) / 8);
	const step = Math.max(1, bitsPerPixel >> 3);
	const lines = new Uint8Array(stride * height);
	for (let y = 0; y < height; y++) {
		const filter = raw[y * (stride + 1)];
		const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
		const out = lines.subarray(y * stride, (y + 1) * stride);
		const up = y ? lines.subarray((y - 1) * stride, y * stride) : null;
		for (let x = 0; x < stride; x++) {
			const a = x >= step ? out[x - step] : 0;
			const c = up && x >= step ? up[x - step] : 0;
			const u = up ? up[x] : 0;
			let v = line[x];
			if (filter === 1) v += a;
			else if (filter === 2) v += u;
			else if (filter === 3) v += (a + u) >> 1;
			else if (filter === 4) {
				const p = a + u - c;
				const pa = Math.abs(p - a);
				const pb = Math.abs(p - u);
				const pc = Math.abs(p - c);
				v += pa <= pb && pa <= pc ? a : pb <= pc ? u : c;
			}
			out[x] = v & 0xff;
		}
	}

	const sample = (y: number, i: number): number => {
		const row = y * stride;
		if (depth === 8) return lines[row + i];
		if (depth === 16) return lines[row + i * 2];
		const bit = i * depth;
		const byte = lines[row + (bit >> 3)];
		const v = (byte >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
		return type === 3 ? v : Math.round((v * 255) / ((1 << depth) - 1));
	};
	const rgba = new Uint8Array(width * height * 4);
	for (let y = 0; y < height; y++)
		for (let x = 0; x < width; x++) {
			const o = (y * width + x) * 4;
			const s = x * channels;
			if (type === 3) {
				const p = sample(y, s);
				if (!palette) return null;
				rgba.set(palette.subarray(p * 3, p * 3 + 3), o);
				rgba[o + 3] = alphas && p < alphas.length ? alphas[p] : 255;
			} else if (type === 0 || type === 4) {
				const g = sample(y, s);
				rgba.fill(g, o, o + 3);
				rgba[o + 3] = type === 4 ? sample(y, s + 1) : 255;
			} else {
				rgba[o] = sample(y, s);
				rgba[o + 1] = sample(y, s + 1);
				rgba[o + 2] = sample(y, s + 2);
				rgba[o + 3] = type === 6 ? sample(y, s + 3) : 255;
			}
		}
	return { width, height, rgba };
}

export function encodePng({ width, height, rgba }: Pixels): Uint8Array {
	const raw = new Uint8Array((width * 4 + 1) * height);
	for (let y = 0; y < height; y++)
		raw.set(
			rgba.subarray(y * width * 4, (y + 1) * width * 4),
			y * (width * 4 + 1) + 1,
		);
	const chunk = (name: string, body: Uint8Array) => {
		const out = Buffer.alloc(12 + body.length);
		out.writeUInt32BE(body.length, 0);
		out.write(name, 4, "latin1");
		out.set(body, 8);
		out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
		return out;
	};
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header.set([8, 6, 0, 0, 0], 8);
	return Buffer.concat([
		Buffer.from(SIGNATURE),
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", new Uint8Array()),
	]);
}

export function icoImage(
	bytes: Uint8Array,
): { side: number; image: Uint8Array } | null {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	if (
		bytes.length < 6 ||
		view.getUint16(0, true) !== 0 ||
		view.getUint16(2, true) !== 1
	)
		return null;
	let best: { side: number; image: Uint8Array } | null = null;
	for (let n = 0; n < view.getUint16(4, true); n++) {
		const e = 6 + n * 16;
		if (e + 16 > bytes.length) break;
		const side = bytes[e] || 256;
		if ((bytes[e + 1] || 256) !== side || (best && side <= best.side)) continue;
		const offset = view.getUint32(e + 12, true);
		best = {
			side,
			image: bytes.subarray(offset, offset + view.getUint32(e + 8, true)),
		};
	}
	return best;
}
