import { readFileSync, writeFileSync } from "node:fs";
import { db } from "@/db";
import { CURATED } from "@/server/curated-logos";
import { MAX_IMAGE } from "@/server/image-size";
import { curateLogo } from "@/server/logos";
import { safeGet } from "@/server/safe-fetch";

const [id, source, domain] = process.argv.slice(2);
const domainOnly = source === "-";
if (!id || !source || (domainOnly && !domain)) {
	console.error(
		"usage: curate-logo.ts <organization id> <file or url, or - with a domain> [domain]",
	);
	process.exit(1);
}

const bytes = domainOnly
	? null
	: source.startsWith("https://")
		? (await safeGet(source, MAX_IMAGE))?.bytes
		: new Uint8Array(readFileSync(source));
if (!domainOnly && !bytes) throw new Error(`could not read ${source}`);

const { entry, stored } = await curateLogo(db(), id, bytes ?? null, domain);
writeFileSync(
	new URL("../src/data/curated-logos.json", import.meta.url),
	`${JSON.stringify(
		Object.fromEntries([...CURATED].sort(([a], [b]) => a.localeCompare(b))),
		null,
		"\t",
	)}\n`,
);
console.log(
	entry.name,
	entry.domain ?? "",
	entry.original ?? "(domain only)",
	stored ? "shown" : "no logo shown",
);
