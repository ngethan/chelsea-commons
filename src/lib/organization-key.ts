const LEGAL_SUFFIXES = new Set([
	"inc",
	"incorporated",
	"llc",
	"ltd",
	"limited",
	"corp",
	"corporation",
	"co",
	"plc",
	"gmbh",
	"pbc",
	"lp",
	"llp",
	"sa",
	"ag",
	"bv",
]);

export function organizationKey(text: string): string {
	const words = text
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/&/g, " and ")
		.replace(/\./g, "")
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);
	while (words.length > 1 && LEGAL_SUFFIXES.has(words[words.length - 1]))
		words.pop();
	return words.join("");
}

const NOTHING = new Set([
	"",
	"na",
	"none",
	"no",
	"nil",
	"null",
	"tbd",
	"tba",
	"unknown",
	"undecided",
	"notsure",
	"notyet",
	"pending",
	"nothing",
	"undisclosed",
]);

export function namesNothing(text: string): boolean {
	return NOTHING.has(organizationKey(text));
}

export function keyIndex(
	rows: Array<{ id: string; name: string; aliases: string[] }>,
): Map<string, string> {
	const index = new Map<string, string>();
	for (const row of rows) {
		const key = organizationKey(row.name);
		if (key && !index.has(key)) index.set(key, row.id);
	}
	for (const row of rows)
		for (const alias of row.aliases) {
			const key = organizationKey(alias);
			if (key && !index.has(key)) index.set(key, row.id);
		}
	return index;
}

export function withAliases(
	row: { name: string; aliases: string[] },
	added: string[],
): string[] {
	const seen = new Set([organizationKey(row.name)]);
	const out: string[] = [];
	for (const alias of [...row.aliases, ...added]) {
		const key = organizationKey(alias);
		if (!key || seen.has(key)) continue;
		seen.add(key);
		out.push(alias.trim());
	}
	return out;
}
