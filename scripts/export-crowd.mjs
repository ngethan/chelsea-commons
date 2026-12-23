#!/usr/bin/env node
// Turns the photos listed in src/data/crowd.ts into the black and white files
// the landing page loads. sharp drops all metadata, GPS included, on export.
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

/** Where every photo's average brightness should land, so they read as one set. */
const TARGET = 0.4;

async function blackAndWhite(file) {
	const flat = await sharp(file)
		.rotate()
		.grayscale()
		.normalise({ lower: 1, upper: 99 })
		.png()
		.toBuffer();
	const { channels } = await sharp(flat).stats();
	const mean = channels[0].mean / 255;
	const gamma = Math.min(
		1.25,
		Math.max(0.6, Math.log(TARGET) / Math.log(mean)),
	);
	const curve = Array.from({ length: 256 }, (_, i) => {
		const lifted = (i / 255) ** gamma;
		const s = lifted * lifted * (3 - 2 * lifted);
		return Math.round(255 * (lifted * 0.55 + s * 0.45));
	});
	const { data, info } = await sharp(flat)
		.toColourspace("b-w")
		.raw()
		.toBuffer({ resolveWithObject: true });
	for (let i = 0; i < data.length; i++) data[i] = curve[data[i]];
	return sharp(data, {
		raw: { width: info.width, height: info.height, channels: info.channels },
	});
}

await mkdir(OUT, { recursive: true });
const written = new Set();

for (const photo of [...CROWD, FINALE]) {
	const image = await blackAndWhite(path.join(ROOT, photo.from));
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
