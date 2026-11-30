import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROUTERS = join(import.meta.dirname, "routers");

const ALLOWED_PUBLIC = new Map([
	[
		"auth.ts:session",
		"Called by the admin layout's beforeLoad to decide whether to redirect, which by definition runs before anybody is signed in. Returns the caller's own user or null, so it discloses only what their cookie already proves.",
	],
]);

const PROCEDURE = /^\t(\w+): (\w+Procedure)\b/gm;

function procedures() {
	const found: Array<{ file: string; name: string; kind: string }> = [];

	for (const file of readdirSync(ROUTERS).filter((f) => f.endsWith(".ts"))) {
		const source = readFileSync(join(ROUTERS, file), "utf8");
		for (const match of source.matchAll(PROCEDURE)) {
			found.push({ file, name: match[1], kind: match[2] });
		}
	}

	return found;
}

describe("tRPC procedures", () => {
	it("finds the routers at all", () => {
		expect(procedures().length).toBeGreaterThan(10);
	});

	it("uses only procedures this app defines", () => {
		for (const procedure of procedures()) {
			expect(
				[
					"publicProcedure",
					"protectedProcedure",
					"adminProcedure",
					"ownerProcedure",
				],
				`${procedure.file}:${procedure.name}`,
			).toContain(procedure.kind);
		}
	});

	it("keeps every endpoint behind a session unless it is argued for", () => {
		const unexplained = procedures()
			.filter((p) => p.kind === "publicProcedure")
			.filter((p) => !ALLOWED_PUBLIC.has(`${p.file}:${p.name}`))
			.map((p) => `${p.file}:${p.name}`);

		expect(unexplained).toEqual([]);
	});

	it("has no stale entries in the allowlist", () => {
		const live = new Set(
			procedures()
				.filter((p) => p.kind === "publicProcedure")
				.map((p) => `${p.file}:${p.name}`),
		);

		for (const key of ALLOWED_PUBLIC.keys()) {
			expect(live, `${key} is allowlisted but no longer public`).toContain(key);
		}
	});
});
