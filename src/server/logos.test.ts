import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("node:dns/promises", () => ({
	lookup: vi.fn(async (host: string) =>
		host.startsWith("internal.")
			? [{ address: "10.0.0.7", family: 4 }]
			: [{ address: "93.184.216.34", family: 4 }],
	),
}));

const { lookup } = await import("node:dns/promises");
const { CURATED, curatedFor, curatedKey } = await import("./curated-logos");
const { declaredIcons, findIcon, manifestIcons, rankIcons } = await import(
	"./find-icon"
);
const { imageSize, usable } = await import("./image-size");
const { isPublicAddress, safeGet } = await import("./safe-fetch");

function png(w: number, h: number) {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
	b.set([0x49, 0x48, 0x44, 0x52], 12);
	new DataView(b.buffer).setUint32(16, w);
	new DataView(b.buffer).setUint32(20, h);
	return b;
}

const base = new URL("https://ramp.com/");

describe("the icon picker", () => {
	it("prefers the apple touch icon, then the manifest, then the largest icon up to 256", () => {
		const { touch, icons, manifest } = declaredIcons(
			`<head>
				<link rel="icon" href="/favicon.ico">
				<link rel="icon" type="image/png" sizes="32x32" href="/32.png">
				<link rel="icon" sizes="192x192" href="/192.png">
				<link rel='apple-touch-icon' href='/touch.png'>
				<link rel="manifest" href="/site.webmanifest">
			</head>`,
			base,
		);
		expect(manifest).toBe("https://ramp.com/site.webmanifest");
		const fromManifest = manifestIcons(
			{
				icons: [
					{ src: "/m-512.png", sizes: "512x512" },
					{ src: "/m-256.png", sizes: "256x256" },
				],
			},
			base,
		);
		const ranked = rankIcons("ramp.com", touch, fromManifest, icons).map(
			(url) => url.replace("https://ramp.com", ""),
		);
		expect(ranked).toEqual([
			"/touch.png",
			"/m-256.png",
			"/m-512.png",
			"/192.png",
			"/32.png",
			"/favicon.ico",
			"/apple-touch-icon.png",
			"https://www.google.com/s2/favicons?domain=ramp.com&sz=256",
			"https://icons.duckduckgo.com/ip3/ramp.com.ico",
		]);
	});

	it("never offers anything but https", () => {
		const { icons } = declaredIcons(
			'<link rel="icon" href="http://ramp.com/a.png"><link rel="icon" href="data:image/png;base64,AA">',
			base,
		);
		expect(icons).toEqual([]);
	});

	it("reads sizes from the bytes and takes only square ones of 64px or more", () => {
		expect(imageSize(png(180, 180))).toMatchObject({
			width: 180,
			type: "image/png",
		});
		expect(usable(imageSize(png(180, 180)))).toBe(true);
		expect(usable(imageSize(png(400, 120)))).toBe(false);
		expect(usable(imageSize(png(32, 32)))).toBe(false);
		expect(usable(imageSize(png(32, 32)), 32)).toBe(true);
		expect(usable(imageSize(png(16, 16)), 32)).toBe(false);
		const square = new TextEncoder().encode('<svg viewBox="0 0 24 24"></svg>');
		const wide = new TextEncoder().encode('<svg viewBox="0 0 120 24"></svg>');
		expect(usable(imageSize(square))).toBe(true);
		expect(imageSize(wide)).toBeNull();
	});
});

describe("fetching", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("refuses private and loopback addresses", () => {
		for (const ip of [
			"127.0.0.1",
			"10.1.2.3",
			"192.168.0.1",
			"172.20.0.1",
			"169.254.169.254",
			"::1",
			"fd00::1",
			"::ffff:127.0.0.1",
		])
			expect(isPublicAddress(ip)).toBe(false);
		expect(isPublicAddress("93.184.216.34")).toBe(true);
	});

	it("does not fetch a host that resolves privately, or follow a redirect to one", async () => {
		const fetch = vi.fn(
			async () =>
				new Response(null, {
					status: 302,
					headers: { location: "https://internal.example.com/" },
				}),
		);
		vi.stubGlobal("fetch", fetch);
		expect(await safeGet("https://internal.example.com/", 1000)).toBeNull();
		expect(await safeGet("https://127.0.0.1/", 1000)).toBeNull();
		expect(await safeGet("http://ramp.com/", 1000)).toBeNull();
		expect(fetch).not.toHaveBeenCalled();

		expect(await safeGet("https://ramp.com/", 1000)).toBeNull();
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("gives up on a slow resolver when the budget runs out", async () => {
		vi.mocked(lookup).mockImplementationOnce(() => new Promise(() => {}));
		const fetch = vi.fn();
		vi.stubGlobal("fetch", fetch);
		const started = Date.now();
		expect(
			await safeGet("https://ramp.com/", 1000, AbortSignal.timeout(50)),
		).toBeNull();
		expect(Date.now() - started).toBeLessThan(1000);
		expect(fetch).not.toHaveBeenCalled();
	});

	it("stops looking for an icon when the budget runs out, however many candidates are left", async () => {
		const fetch = vi.fn(
			(_: URL, init: RequestInit) =>
				new Promise<Response>((_, reject) =>
					init.signal?.addEventListener("abort", () =>
						reject(init.signal?.reason),
					),
				),
		);
		vi.stubGlobal("fetch", fetch);
		const started = Date.now();
		expect(await findIcon("ramp.com", AbortSignal.timeout(100))).toBeNull();
		expect(Date.now() - started).toBeLessThan(1000);
	});

	it("skips a wide wordmark for the next square icon", async () => {
		const files: Record<string, () => Response> = {
			"https://ramp.com/": () =>
				new Response(
					'<link rel="apple-touch-icon" href="/wide.png"><link rel="icon" sizes="96x96" href="/96.png">',
					{ headers: { "content-type": "text/html" } },
				),
			"https://ramp.com/wide.png": () => new Response(png(300, 80)),
			"https://ramp.com/96.png": () => new Response(png(96, 96)),
		};
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async (url: URL) =>
					files[String(url)]?.() ?? new Response(null, { status: 404 }),
			),
		);
		const icon = await findIcon("ramp.com");
		expect(icon?.picture).toMatchObject({ width: 96, height: 96 });
	});
});

describe("the curated registry", () => {
	const registry = new Map(
		[
			{
				name: "Amazon",
				kind: "company",
				domain: "amazon.com",
				original: "https://blob/amazon.png",
			},
			{
				name: "Amazon Web Services",
				kind: "company",
				domain: "amazon.com",
				original: "https://blob/aws.png",
			},
			{
				name: "Also Capital",
				kind: "company",
				original: "https://blob/also.png",
			},
			{
				name: "New York University",
				kind: "university",
				domain: "nyu.edu",
				original: "https://blob/nyu.png",
			},
			{ name: "Warp", kind: "company", domain: "joinwarp.com" },
		].map((e) => [curatedKey(e.kind as "company", e.name), e as never]),
	);
	const find = (
		name: string,
		kind: "company" | "university",
		domain: string | null,
		aliases: string[] = [],
	) => curatedFor({ name, kind, domain, aliases }, registry);

	it("finds an entry by name or alias, never across kinds or domains", () => {
		expect(find("Amazon Web Services", "company", "amazon.com")?.original).toBe(
			"https://blob/aws.png",
		);
		expect(
			find("Amazon.com, Inc.", "company", "amazon.com", ["Amazon"])?.original,
		).toBe("https://blob/amazon.png");
		expect(find("Amazon", "company", null)?.original).toBe(
			"https://blob/amazon.png",
		);
		expect(find("Also Capital LLC", "company", null)?.original).toBe(
			"https://blob/also.png",
		);
		expect(
			find("AWS", "company", "amazon.com", ["Amazon Web Services"])?.original,
		).toBe("https://blob/aws.png");
		expect(find("New York University", "company", "nyu.edu")).toBeNull();
		expect(find("Amazon", "company", "amazon.co.uk")).toBeNull();
		expect(find("AWS", "company", "amazon.com")).toBeNull();
	});

	it("lets an entry with only a domain name the site, for its namesake alone", () => {
		expect(find("Warp", "company", null)?.domain).toBe("joinwarp.com");
		expect(find("Warp", "company", "warp.dev")).toBeNull();
	});

	it("keys every entry of the real file by its kind and name", () => {
		const keys = [...CURATED].map(([key, e]) => [
			key,
			curatedKey(e.kind, e.name),
		]);
		expect(keys.filter(([a, b]) => a !== b)).toEqual([]);
		expect(CURATED.size).toBeGreaterThanOrEqual(223);
	});
});
