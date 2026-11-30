import type { LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("node:dns/promises", () => ({ lookup: vi.fn() }));

type Pinned = { options: { connect: { lookup: LookupFunction } } };
vi.mock("undici", () => ({
	Agent: vi.fn(function (this: unknown, options: unknown) {
		return { options, destroy: async () => {} };
	}),
}));

const { lookup } = await import("node:dns/promises");
const { safeGet } = await import("./safe-fetch");

const PUBLIC = [{ address: "93.184.216.34", family: 4 }];
const PRIVATE = [{ address: "10.0.0.7", family: 4 }];

function answers(...replies: LookupAddress[][]) {
	const mocked = vi.mocked(lookup) as unknown as ReturnType<typeof vi.fn>;
	mocked.mockReset();
	for (const reply of replies) mocked.mockResolvedValueOnce(reply);
	return mocked;
}

function connectsTo(dispatcher: unknown, all: boolean) {
	const { lookup: pinned } = (dispatcher as Pinned).options.connect;
	return new Promise((resolve) =>
		pinned("ramp.com", { all }, (_err, address) => resolve(address)),
	);
}

afterEach(() => vi.unstubAllGlobals());

describe("safeGet", () => {
	it("connects to the address it checked, whatever the name resolves to after", async () => {
		const dns = answers(PUBLIC, PRIVATE);
		const fetch = vi.fn(
			async (_url: URL, _init: { dispatcher: unknown }) => new Response("ok"),
		);
		vi.stubGlobal("fetch", fetch);

		const got = await safeGet("https://ramp.com/", 1000);
		expect(new TextDecoder().decode(got?.bytes)).toBe("ok");
		expect(dns).toHaveBeenCalledTimes(1);
		const { dispatcher } = fetch.mock.calls[0][1];
		expect(await connectsTo(dispatcher, true)).toEqual(PUBLIC);
		expect(await connectsTo(dispatcher, false)).toBe("93.184.216.34");
	});

	it("checks every redirect again, and stops at one that now resolves privately", async () => {
		answers(PUBLIC, PRIVATE);
		const fetch = vi.fn(
			async () =>
				new Response(null, {
					status: 302,
					headers: { location: "/next" },
				}),
		);
		vi.stubGlobal("fetch", fetch);

		expect(await safeGet("https://ramp.com/", 1000)).toBeNull();
		expect(fetch).toHaveBeenCalledTimes(1);
	});

	it("answers nothing for a Location that is not a URL", async () => {
		answers(PUBLIC);
		vi.stubGlobal(
			"fetch",
			vi.fn(
				async () =>
					new Response(null, {
						status: 301,
						headers: { location: "https://[nope" },
					}),
			),
		);
		await expect(safeGet("https://ramp.com/", 1000)).resolves.toBeNull();
	});
});
