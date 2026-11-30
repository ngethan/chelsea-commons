import {
	MAX_IMAGE,
	MIN_SMALL_SIDE,
	type Picture,
	attr,
	imageSize,
	usable,
} from "./image-size";
import { BEST, type Treated, treatIcon } from "./logo-treatment";
import { safeGet } from "./safe-fetch";

const MAX_HTML = 600_000;
const MAX_MANIFEST = 100_000;
const PREFERRED_SIDE = 256;
const MAX_TRIES = 9;

export type Candidate = { url: string; declared: number };

export type Icon = { bytes: Uint8Array; picture: Picture; treated: Treated };

function largestSize(sizes: string | null | undefined): number {
	if (!sizes) return 0;
	if (/\bany\b/i.test(sizes)) return PREFERRED_SIDE;
	let best = 0;
	for (const m of sizes.matchAll(/(\d+)\s*x\s*(\d+)/gi)) {
		const [w, h] = [Number(m[1]), Number(m[2])];
		if (w === h) best = Math.max(best, w);
	}
	return best;
}

function resolved(href: string | null, base: URL): string | null {
	if (!href) return null;
	try {
		const url = new URL(href, base);
		return url.protocol === "https:" ? url.href : null;
	} catch {
		return null;
	}
}

export function declaredIcons(
	html: string,
	base: URL,
): { touch: Candidate[]; icons: Candidate[]; manifest: string | null } {
	const touch: Candidate[] = [];
	const icons: Candidate[] = [];
	let manifest: string | null = null;
	for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) {
		const rel = (attr(tag, "rel") ?? "").toLowerCase().split(/\s+/);
		const url = resolved(attr(tag, "href"), base);
		if (!url) continue;
		if (rel.includes("manifest")) manifest ??= url;
		else if (rel.some((r) => r.startsWith("apple-touch-icon")))
			touch.push({ url, declared: largestSize(attr(tag, "sizes")) || 180 });
		else if (rel.includes("icon"))
			icons.push({ url, declared: largestSize(attr(tag, "sizes")) });
	}
	return { touch, icons, manifest };
}

export function manifestIcons(json: unknown, base: URL): Candidate[] {
	const icons = (json as { icons?: unknown })?.icons;
	if (!Array.isArray(icons)) return [];
	return icons.flatMap((icon) => {
		const url = resolved(typeof icon?.src === "string" ? icon.src : null, base);
		return url ? [{ url, declared: largestSize(icon.sizes) }] : [];
	});
}

const fit = (c: Candidate) =>
	c.declared === 0
		? 3 * PREFERRED_SIDE
		: c.declared <= PREFERRED_SIDE
			? PREFERRED_SIDE - c.declared
			: c.declared;

export const rankIcons = (domain: string, ...groups: Candidate[][]) => [
	...new Set([
		...groups.flatMap((g) =>
			[...g].sort((a, b) => fit(a) - fit(b)).map((c) => c.url),
		),
		`https://${domain}/apple-touch-icon.png`,
		`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=${PREFERRED_SIDE}`,
		`https://${domain}/favicon.ico`,
		`https://icons.duckduckgo.com/ip3/${encodeURIComponent(domain)}.ico`,
	]),
];

async function fetchIcon(url: string, budget?: AbortSignal) {
	const got = await safeGet(url, MAX_IMAGE, budget);
	const picture = got ? imageSize(got.bytes) : null;
	return got && usable(picture, MIN_SMALL_SIDE)
		? { bytes: got.bytes, picture, treated: treatIcon(got.bytes, picture.type) }
		: null;
}

const tier = (icon: Icon) => (usable(icon.picture) ? icon.treated.score : 0);

const better = (icon: Icon, than: Icon | null) =>
	!than ||
	tier(icon) > tier(than) ||
	(tier(icon) === 0 &&
		tier(than) === 0 &&
		icon.picture.width > than.picture.width);

export async function findIcon(
	domain: string,
	budget?: AbortSignal,
): Promise<Icon | null> {
	const home =
		(await safeGet(`https://${domain}/`, MAX_HTML, budget)) ??
		(domain.startsWith("www.")
			? null
			: await safeGet(`https://www.${domain}/`, MAX_HTML, budget));
	let declared: ReturnType<typeof declaredIcons> = {
		touch: [],
		icons: [],
		manifest: null,
	};
	let fromManifest: Candidate[] = [];
	if (home && /html/i.test(home.type)) {
		declared = declaredIcons(new TextDecoder().decode(home.bytes), home.url);
		const read = declared.manifest
			? await safeGet(declared.manifest, MAX_MANIFEST, budget)
			: null;
		if (read) {
			try {
				fromManifest = manifestIcons(
					JSON.parse(new TextDecoder().decode(read.bytes)),
					read.url,
				);
			} catch {}
		}
	}
	let best: Icon | null = null;
	for (const url of rankIcons(
		domain,
		declared.touch,
		fromManifest,
		declared.icons,
	).slice(0, MAX_TRIES)) {
		const icon = await fetchIcon(url, budget);
		if (icon && better(icon, best)) best = icon;
		if (best && tier(best) === BEST) break;
	}
	return best;
}
