import { organization } from "@/db/schema";
import { eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { CURATED, curatedKey } from "./curated-logos";
import { curateLogo, fillLogos } from "./logos";
import { type Pixels, encodePng } from "./png";
import { RUN, describeDb, testDb } from "./test-db";

const blobs = vi.hoisted(() => new Map<string, Uint8Array<ArrayBuffer>>());

vi.mock("@vercel/blob", () => ({
	put: vi.fn(
		async (
			path: string,
			body: Buffer,
			{ addRandomSuffix }: { addRandomSuffix?: boolean },
		) => {
			const url = `https://blob.test/${path}${addRandomSuffix ? `-${crypto.randomUUID().slice(0, 8)}` : ""}`;
			blobs.set(url, new Uint8Array(body));
			return { url };
		},
	),
}));

vi.mock("node:dns/promises", () => ({
	lookup: vi.fn(async () => [{ address: "93.184.216.34", family: 4 }]),
}));

const db = testDb;
const site = `${RUN}.test`;
const realFetch = globalThis.fetch;

function mark(shade: number) {
	const side = 64;
	const rgba = new Uint8Array(side * side * 4).fill(255);
	for (let y = 16; y < 48; y++)
		for (let x = 16; x < 48; x++)
			rgba.set([shade, shade, shade, 255], (y * side + x) * 4);
	return new Uint8Array(
		encodePng({ width: side, height: side, rgba } satisfies Pixels),
	);
}

let icon = mark(20);
let onIcon = async () => {};
let hang = false;

function serve() {
	vi.stubGlobal(
		"fetch",
		vi.fn(async (input: string | URL, init?: RequestInit) => {
			const url = new URL(String(input));
			if (url.hostname === "blob.test") {
				const bytes = blobs.get(url.href);
				return bytes
					? new Response(bytes, { headers: { "content-type": "image/png" } })
					: new Response(null, { status: 404 });
			}
			if (url.hostname.endsWith(site)) {
				if (hang)
					return new Promise<Response>((_, reject) =>
						init?.signal?.addEventListener("abort", () =>
							reject(init.signal?.reason),
						),
					);
				if (url.pathname !== "/apple-touch-icon.png")
					return new Response(null, { status: 404 });
				await onIcon();
				return new Response(icon, { headers: { "content-type": "image/png" } });
			}
			if (/google|duckduckgo/.test(url.hostname))
				return new Response(null, { status: 404 });
			return realFetch(input, init);
		}),
	);
}

async function make(name = `Logo ${RUN}`) {
	const [row] = await db()
		.insert(organization)
		.values({ name, domain: site })
		.returning({ id: organization.id });
	return row.id;
}

const read = async (id: string) =>
	(await db().select().from(organization).where(eq(organization.id, id)))[0];

describeDb("organization logos", () => {
	beforeEach(() => {
		vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test");
		icon = mark(20);
		onIcon = async () => {};
		hang = false;
		serve();
	});
	afterEach(async () => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		await db()
			.delete(organization)
			.where(like(organization.name, `%${RUN}%`));
	});
	afterAll(() => vi.restoreAllMocks());

	it("lands a rerun of the treatment on the same blobs", async () => {
		const id = await make();
		expect(await fillLogos(db(), [id])).toBe(1);
		const first = await read(id);
		expect(first.logoUrl).toMatch(/^https:\/\/blob\.test\/logos\//);
		expect(await fillLogos(db(), [id], { again: true })).toBe(1);
		const second = await read(id);
		expect([second.logoUrl, second.logoOriginalUrl]).toEqual([
			first.logoUrl,
			first.logoOriginalUrl,
		]);
	});

	it("does not count a logo whose organization moved to another domain meanwhile", async () => {
		const id = await make();
		onIcon = async () => {
			await db()
				.update(organization)
				.set({ domain: `moved.${site}` })
				.where(eq(organization.id, id));
		};
		expect(await fillLogos(db(), [id])).toBe(0);
		expect(await read(id)).toMatchObject({
			domain: `moved.${site}`,
			logoUrl: null,
		});
	});

	it("stops at the budget, not after the organization it started", async () => {
		const id = await make();
		hang = true;
		const started = Date.now();
		expect(await fillLogos(db(), [id], { budgetMs: 300 })).toBe(0);
		expect(Date.now() - started).toBeLessThan(2000);
	});

	it("replaces a curated logo with the site's own when given only the same domain", async () => {
		const id = await make();
		const chosen = mark(200);
		const curated = await curateLogo(db(), id, chosen);
		expect(curated.stored).toBe(true);
		const before = await read(id);
		expect(blobs.get(before.logoOriginalUrl ?? "")).toEqual(chosen);

		const fromSite = await curateLogo(db(), id, null, site);
		expect(fromSite).toEqual({
			entry: { name: `Logo ${RUN}`, kind: "company", domain: site },
			stored: true,
		});
		const after = await read(id);
		expect(blobs.get(after.logoOriginalUrl ?? "")).toEqual(icon);
		expect(CURATED.get(curatedKey("company", `Logo ${RUN}`))).toEqual(
			fromSite.entry,
		);
	});

	it("refuses a logo without its style and original", async () => {
		await expect(
			db()
				.insert(organization)
				.values({ name: `Half ${RUN}`, logoUrl: "https://blob.test/x.png" }),
		).rejects.toThrow();
	});
});
