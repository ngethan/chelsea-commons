#!/usr/bin/env node
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const EVENTS_DIR = path.join(ROOT, "public", "assets", "events");
const EVENTS_JSON = path.join(
	ROOT,
	"src",
	"data",
	"luma-events.generated.json",
);
const OUTPUT_PATH = path.join(
	ROOT,
	"src",
	"data",
	"event-galleries.generated.json",
);
const PUBLIC_PREFIX = "/assets/events";

const IMAGE_EXTENSIONS = new Set([
	".jpg",
	".jpeg",
	".png",
	".webp",
	".avif",
	".gif",
]);

async function loadEvents() {
	if (!existsSync(EVENTS_JSON)) return [];
	try {
		const data = JSON.parse(await readFile(EVENTS_JSON, "utf8"));
		return Array.isArray(data.events) ? data.events : [];
	} catch (err) {
		console.warn(
			`warn: could not read ${path.relative(ROOT, EVENTS_JSON)}: ${err.message}`,
		);
		return [];
	}
}

async function listGalleryDirs() {
	if (!existsSync(EVENTS_DIR)) return [];
	const entries = await readdir(EVENTS_DIR, { withFileTypes: true });
	return entries.filter((e) => e.isDirectory()).map((e) => e.name);
}

async function listImages(dirName) {
	const dir = path.join(EVENTS_DIR, dirName);
	const entries = await readdir(dir, { withFileTypes: true });
	return entries
		.filter(
			(e) =>
				e.isFile() && IMAGE_EXTENSIONS.has(path.extname(e.name).toLowerCase()),
		)
		.map((e) => e.name)
		.sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
		.map((name) => `${PUBLIC_PREFIX}/${dirName}/${name}`);
}

function folderMatchesId(dirName, id) {
	return dirName === id || dirName.startsWith(`${id}-`);
}

function slugify(title) {
	return (title ?? "")
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

function folderNameFor(event) {
	const slug = slugify(event.title);
	return slug ? `${event.id}-${slug}` : event.id;
}

async function main() {
	const events = await loadEvents();

	if (events.length > 0) {
		await mkdir(EVENTS_DIR, { recursive: true });
		const existing = await listGalleryDirs();
		for (const event of events) {
			if (existing.some((d) => folderMatchesId(d, event.id))) continue;
			const dirName = folderNameFor(event);
			await mkdir(path.join(EVENTS_DIR, dirName), { recursive: true });
			console.log(`Created ${PUBLIC_PREFIX}/${dirName}/`);
		}
	}

	const dirs = await listGalleryDirs();
	const galleries = {};
	const matchedDirs = new Set();

	for (const event of events) {
		const matches = dirs.filter((d) => folderMatchesId(d, event.id));
		if (matches.length === 0) continue;
		if (matches.length > 1) {
			console.warn(
				`warn: multiple folders match event "${event.id}" (${matches.join(", ")}); using "${matches[0]}".`,
			);
		}
		const dirName = matches[0];
		matchedDirs.add(dirName);
		const images = await listImages(dirName);
		if (images.length === 0) continue;
		galleries[event.id] = images;
	}

	for (const dirName of dirs) {
		if (!matchedDirs.has(dirName)) {
			console.warn(
				`warn: folder "${dirName}" does not match any known event id; its photos won't appear until an event uses that id as a prefix.`,
			);
		}
	}

	const output = {
		generatedAt: new Date().toISOString(),
		galleries,
	};
	await writeFile(
		OUTPUT_PATH,
		`${JSON.stringify(output, null, "\t")}\n`,
		"utf8",
	);

	const count = Object.keys(galleries).length;
	console.log(
		`Wrote ${count} event ${count === 1 ? "gallery" : "galleries"} to ${path.relative(ROOT, OUTPUT_PATH)}`,
	);

	if (events.length > 0) {
		console.log("\nEvent folders (drop photos into public/assets/events/):");
		for (const e of events) {
			const has = galleries[e.id]?.length;
			const marker = has ? `✓ ${has} photo${has === 1 ? "" : "s"}` : "—";
			console.log(`  ${e.id}  [${marker}]  ${e.title ?? ""}`);
		}
	}
}

main().catch((err) => {
	console.error(`error: event gallery sync failed: ${err.message}`);
	process.exit(1);
});
