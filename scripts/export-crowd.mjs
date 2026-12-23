#!/usr/bin/env node
// Gives the photos listed in src/data/crowd.ts one film grade and exports the
// files the landing page loads. sharp drops all metadata, GPS included, on export.
import { mkdir, readdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import {
	CROWD,
	FINALE,
	FINALE_WIDTH,
	WIDTHS,
	crowdSrc,
} from "../src/data/crowd.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "public/assets/crowd");

// shortcut: borrows the sharp that next, a peer of another package, installs.
// Make it a devDependency if this ever fails to resolve.
const sharp = createRequire(
	path.join(ROOT, "node_modules/.pnpm/node_modules/"),
)("sharp");

/** How far each photo's own cast is pulled back to neutral, from 0 to 1. */
const BALANCE = 0.62;
/** Where every photo's average brightness should land. */
const BRIGHTNESS = 0.42;
const SATURATION = 0.86;
/** Film never reaches full black or full white. */
const BLACK = 0.035;
const WHITE = 0.975;
/** Cool shadows and warm highlights, the same in every photo. */
const SHADOW = [-0.012, 0.002, 0.016];
const HIGHLIGHT = [0.014, 0.004, -0.018];

const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

async function grade(file) {
	const { data, info } = await sharp(file)
		.rotate()
		.toColourspace("srgb")
		.removeAlpha()
		.raw()
		.toBuffer({ resolveWithObject: true });

	const { channels } = await sharp(data, { raw: info }).stats();
	const means = channels.map((c) => c.mean / 255);
	const grey = (means[0] + means[1] + means[2]) / 3;
	const gains = means.map((m) => clamp((grey / m) ** BALANCE, 0.6, 1.9));
	const gamma = clamp(Math.log(BRIGHTNESS) / Math.log(grey), 0.62, 1.2);

	for (let i = 0; i < data.length; i += 3) {
		const rgb = [0, 1, 2].map(
			(c) => Math.min(1, (data[i + c] / 255) * gains[c]) ** gamma,
		);
		const luma = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
		for (let c = 0; c < 3; c++) {
			let v = luma + (rgb[c] - luma) * SATURATION;
			v += SHADOW[c] * (1 - luma) + HIGHLIGHT[c] * luma;
			v = clamp(v, 0, 1);
			v = v * 0.7 + v * v * (3 - 2 * v) * 0.3;
			data[i + c] = Math.round(255 * (BLACK + v * (WHITE - BLACK)));
		}
	}
	return {
		image: sharp(data, { raw: info }),
		aspect: info.width / info.height,
	};
}

await mkdir(OUT, { recursive: true });
const written = new Set();

for (const photo of [...CROWD, FINALE]) {
	const { image, aspect } = await grade(path.join(ROOT, photo.from));
	if (Math.abs(aspect - photo.aspect) > 0.02)
		console.warn(
			`${photo.name}: set aspect to ${aspect.toFixed(2)} in src/data/crowd.ts`,
		);
	const widths = photo === FINALE ? [...WIDTHS, FINALE_WIDTH] : WIDTHS;
	for (const width of widths) {
		const file = path.basename(crowdSrc(photo, width));
		const { size } = await image
			.clone()
			.resize({ width, withoutEnlargement: true })
			.webp({ quality: width > 1200 ? 68 : 74, effort: 6 })
			.toFile(path.join(OUT, file));
		written.add(file);
		console.log(`${file} ${Math.round(size / 1024)} KB`);
	}
}

for (const file of await readdir(OUT)) {
	if (!written.has(file)) await rm(path.join(OUT, file));
}
