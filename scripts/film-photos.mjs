/**
 * Exports the landing page's photos: `node scripts/film-photos.mjs`.
 *
 * Reads src/components/film/photos.json, gives every picture the same film
 * grade, samples one color from each, and writes public/assets/film plus
 * src/components/film/photos.generated.json. sharp drops all metadata on
 * write, GPS included.
 */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import sharp from "sharp";

const ASSETS = "public/assets";
const OUT = `${ASSETS}/film`;
const LIST = "src/components/film/photos.json";
/** Longest side. No photo is ever shown larger than about 300px. */
const SIZE = 600;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

function toOklch(r, g, b) {
	const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	const [R, G, B] = [lin(r), lin(g), lin(b)];
	const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
	const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
	const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
	const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
	const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
	const Bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
	return [L, Math.hypot(A, Bb), (Math.atan2(Bb, A) * 180) / Math.PI];
}

function oklchToHex(L, C, h) {
	const a = C * Math.cos((h * Math.PI) / 180);
	const b = C * Math.sin((h * Math.PI) / 180);
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const gamma = (c) =>
		c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
	return `#${[
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
	]
		.map((c) =>
			Math.round(clamp(gamma(clamp(c))) * 255)
				.toString(16)
				.padStart(2, "0"),
		)
		.join("")}`;
}

/** One grade for every picture: half the color cast out, shared black and
 * white points and middle gray, loud color pulled in, cool shadows. */
function grade({ data, info }, bw) {
	const n = info.width * info.height;
	const hist = new Uint32Array(256);
	const sum = [0, 0, 0];
	for (let i = 0; i < data.length; i += 3) {
		const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
		hist[Math.round(luma(r, g, b))]++;
		sum[0] += r;
		sum[1] += g;
		sum[2] += b;
	}
	const at = (q) => {
		let seen = 0;
		for (let v = 0; v < 256; v++) {
			seen += hist[v];
			if (seen >= n * q) return v / 255;
		}
		return 1;
	};
	const black = Math.min(at(0.005), 0.16);
	const white = Math.max(at(0.995), 0.62);
	const middle = clamp((at(0.5) - black) / (white - black), 0.05, 0.9);
	const gamma = clamp(
		Math.log(mix(middle, 0.36, 0.5)) / Math.log(middle),
		0.6,
		1.35,
	);
	const gray = (sum[0] + sum[1] + sum[2]) / 3;
	const balance = sum.map((s) => clamp((gray / s) ** 0.5, 0.78, 1.42));

	for (let i = 0; i < data.length; i += 3) {
		const c = [0, 1, 2].map(
			(k) =>
				clamp(((data[i + k] / 255) * balance[k] - black) / (white - black)) **
				gamma,
		);
		const y = luma(...c);
		const curved = mix(y, y * y * (3 - 2 * y), 0.35);
		const lift = y > 0.001 ? curved / y : 1;
		const loud = Math.max(...c) - Math.min(...c);
		const saturation = bw ? 0 : 1.06 - 0.38 * loud;
		const cool = bw ? 0 : (1 - curved) ** 3 * 0.022;
		data[i] = 255 * clamp(mix(y, c[0], saturation) * lift - cool * 0.5);
		data[i + 1] = 255 * clamp(mix(y, c[1], saturation) * lift);
		data[i + 2] = 255 * clamp(mix(y, c[2], saturation) * lift + cool);
	}
	return sharp(data, { raw: info });
}

/** The hues that really occur in a picture, strongest first. */
async function huesOf(image) {
	const { data } = await image
		.clone()
		.resize(96, 96, { fit: "fill" })
		.raw()
		.toBuffer({ resolveWithObject: true });
	const bins = new Float64Array(24);
	for (let i = 0; i < data.length; i += 3) {
		const [L, C, h] = toOklch(
			data[i] / 255,
			data[i + 1] / 255,
			data[i + 2] / 255,
		);
		if (L < 0.2 || C < 0.025) continue;
		bins[Math.floor(((h + 360) % 360) / 15)] += C * L;
	}
	const top = Math.max(...bins);
	return [...bins]
		.map((w, i) => ({ hue: i * 15 + 7.5, weight: w / top }))
		.filter((b) => b.weight > 0.06)
		.sort((a, b) => b.weight - a.weight);
}

const list = JSON.parse(await readFile(LIST, "utf8"));
await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });

const raw = (image) =>
	image
		.removeAlpha()
		.toColourspace("srgb")
		.raw()
		.toBuffer({ resolveWithObject: true });
const fit = { fit: "inside", withoutEnlargement: true };

const photos = await Promise.all(
	list.map(async (photo) => {
		const image = grade(
			await raw(
				sharp(`${ASSETS}/${photo.src}`)
					.rotate()
					.resize(SIZE * 2, SIZE * 2, fit),
			),
			photo.bw,
		);
		const saved = await image
			.clone()
			.resize(SIZE, SIZE, fit)
			.webp({ quality: 70, effort: 6 })
			.toFile(`${OUT}/${photo.id}.webp`);
		return { photo, saved, hues: await huesOf(image) };
	}),
);

// Most of these rooms are lit orange. Each picture gives the hue it holds
// that the pictures before it have not used yet.
const used = [];
const gap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const generated = photos.map(({ photo, saved, hues }) => {
	const score = ({ hue, weight }) =>
		Math.min(60, ...used.map((u) => gap(u, hue))) + weight * 14;
	const pick = [...hues].sort((a, b) => score(b) - score(a))[0];
	if (pick) used.push(pick.hue);
	return {
		id: photo.id,
		alt: photo.alt,
		focus: photo.focus,
		ratio: Number((saved.width / saved.height).toFixed(4)),
		color: pick ? oklchToHex(0.7, 0.145, pick.hue) : "#a3a3a3",
	};
});
await writeFile(
	"src/components/film/photos.generated.json",
	`${JSON.stringify(generated, null, "\t")}\n`,
);
console.log(generated.map((e) => `${e.id} ${e.color}`).join("\n"));
