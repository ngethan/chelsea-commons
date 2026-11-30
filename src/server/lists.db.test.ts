import { db } from "@/db";
import {
	activity,
	application,
	contact,
	experience,
	interaction,
	organization,
	user,
} from "@/db/schema";
import { encodeCursor } from "@/server/keyset";
import {
	type ContactQuery,
	contactTargetIds,
	organizationTargetIds,
} from "@/server/lists";
import { createCoreCaller } from "@/server/trpc/root";
import { TRPCError } from "@trpc/server";
import { eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { describeDb } from "./test-db";

const T = `lt${Date.now().toString(36)}`;
const actorId = `user-${T}`;
const ids: Record<string, string> = {};
const orgIds: Record<string, string> = {};
const appOf: Record<string, string> = {};

function caller() {
	return createCoreCaller({
		headers: new Headers(),
		db: db(),
		role: "member",
		user: {
			id: actorId,
			email: `actor.${T}@example.test`,
			name: "List test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	});
}

async function everyPage<R>(
	fetch: (cursor: string | null) => Promise<{
		rows: R[];
		nextCursor: string | null;
	}>,
) {
	const rows: R[] = [];
	let cursor: string | null = null;
	for (let n = 0; n < 50; n++) {
		const page = await fetch(cursor);
		rows.push(...page.rows);
		cursor = page.nextCursor;
		if (!cursor) return rows;
	}
	throw new Error("did not end");
}

const byId = (...names: string[]) =>
	names.map((n) => ids[n]).sort((a, b) => (a < b ? -1 : 1));

describeDb("paged lists against a database", () => {
	beforeAll(async () => {
		Reflect.deleteProperty(process.env, "OPENAI_API_KEY");
		const d = db();
		await d.insert(user).values({
			id: actorId,
			name: "List test",
			email: `actor.${T}@example.test`,
		});

		const people: Array<[string, Partial<typeof contact.$inferInsert>]> = [
			["alpha", { name: `${T} Alpha`, status: "committed", tags: ["VIP"] }],
			["alpha2", { name: `${T} alpha`, status: "prospect", tags: ["vip"] }],
			["beta", { name: `${T} Beta`, pocs: ["Will Text"], tags: [`${T}-bulk`] }],
			["gamma", { name: `${T} Gamma 100%_off`, tags: [`${T}-bulk`] }],
			["zz", { email: `${T}zz@example.test`, tags: [`${T}-bulk`] }],
			["delta", { name: `${T} Delta`, title: "Partner" }],
			["gone", { name: `${T} Gone`, deletedAt: new Date() }],
		];
		for (const [key, fields] of people) {
			const [row] = await d
				.insert(contact)
				.values({ segment: "network", ...fields })
				.returning({ id: contact.id });
			ids[key] = row.id;
		}

		const t1 = new Date("2026-01-01T10:00:00.123Z");
		await d.insert(interaction).values([
			{ contactId: ids.alpha, occurredAt: t1, summary: T },
			{ contactId: ids.alpha2, occurredAt: t1, summary: T },
			{ contactId: ids.delta, occurredAt: t1, summary: T },
		]);
		await d.execute(
			sql`update interaction set occurred_at = occurred_at + interval '1 microsecond' where contact_id = ${ids.delta}`,
		);

		const orgs = await d
			.insert(organization)
			.values([
				{ name: `${T} Org B`, kind: "company" },
				{ name: `${T} Org A`, kind: "company" },
				{ name: `${T} Org C`, kind: "company" },
			])
			.returning({ id: organization.id, name: organization.name });
		for (const o of orgs) orgIds[o.name.slice(-1)] = o.id;
		await d.insert(experience).values([
			{ contactId: ids.alpha, kind: "work", organizationId: orgIds.A },
			{ contactId: ids.beta, kind: "work", organizationId: orgIds.A },
			{ contactId: ids.gamma, kind: "work", organizationId: orgIds.B },
			{
				contactId: ids.delta,
				kind: "work",
				organizationId: orgIds.C,
				title: "Partner",
			},
		]);

		const apps = await d
			.insert(application)
			.values([
				{ contactId: ids.alpha, program: T, cycle: "One", submittedAt: t1 },
				{ contactId: ids.alpha2, program: T, cycle: "One", submittedAt: t1 },
				{ contactId: ids.beta, program: T, cycle: "One" },
				{
					contactId: ids.gamma,
					program: T,
					cycle: "One",
					stage: "interview",
					submittedAt: new Date("2025-06-01T00:00:00Z"),
				},
				{ contactId: ids.zz, program: T, cycle: "One" },
				{ contactId: ids.gone, program: T, cycle: "One" },
			])
			.returning({ id: application.id, contactId: application.contactId });
		for (const a of apps) appOf[a.contactId] = a.id;
	});

	afterAll(async () => {
		if (!ids.alpha) return;
		const d = db();
		await d.delete(activity).where(eq(activity.actorUserId, actorId));
		await d.delete(contact).where(inArray(contact.id, Object.values(ids)));
		await d.delete(organization).where(like(organization.name, `${T} %`));
		await d.delete(user).where(eq(user.id, actorId));
	});

	describe("contacts", () => {
		const page = (
			sort: { key: "lastTouch"; dir: "asc" | "desc" } | null,
			limit: number,
		) =>
			everyPage((cursor) =>
				caller().contacts.list({ q: T, sort, cursor, limit }),
			).then((rows) => rows.map((r) => r.id));

		it("pages by name, a tie broken by id, at every page size", async () => {
			const expected = [
				...byId("alpha", "alpha2"),
				ids.beta,
				ids.delta,
				ids.gamma,
				ids.zz,
			];
			for (const limit of [1, 2, 4, 100])
				expect(await page(null, limit)).toEqual(expected);
		});

		it("sorts by last touch either way, the untouched last both times", async () => {
			const untouched = [ids.beta, ids.gamma, ids.zz];
			for (const limit of [1, 2, 3]) {
				expect(await page({ key: "lastTouch", dir: "desc" }, limit)).toEqual([
					ids.delta,
					...byId("alpha", "alpha2"),
					...untouched,
				]);
				expect(await page({ key: "lastTouch", dir: "asc" }, limit)).toEqual([
					...byId("alpha", "alpha2"),
					ids.delta,
					...untouched,
				]);
			}
		});

		it("counts what matches and what the segment holds, on the first page only", async () => {
			const first = await caller().contacts.list({ q: T, tags: ["vip"] });
			expect(first.counts?.matching).toBe(2);
			expect(first.counts?.total).toBeGreaterThanOrEqual(6);
			const second = await caller().contacts.list({
				q: T,
				limit: 1,
				cursor: first.nextCursor ?? encodeCursor(["x", ids.alpha]),
			});
			expect(second.counts).toBeNull();
		});

		it("refuses a cursor it could not have written", async () => {
			const bad = [
				"not a cursor",
				encodeCursor(["only one"]),
				encodeCursor(["a", "not-a-uuid"]),
				encodeCursor(["a", null]),
				encodeCursor(["yesterday", "x", ids.alpha]),
			];
			for (const cursor of bad) {
				const sort =
					cursor === bad[4]
						? ({ key: "lastTouch", dir: "desc" } as const)
						: null;
				await expect(
					caller().contacts.list({ q: T, cursor, sort }),
				).rejects.toSatisfy(
					(e) => e instanceof TRPCError && e.code === "BAD_REQUEST",
				);
			}
		});

		it("matches the people each filter names", async () => {
			const fixture = new Set(Object.values(ids));
			const cases: Array<[ContactQuery, string[]]> = [
				[{ q: T }, ["alpha", "alpha2", "beta", "gamma", "zz", "delta"]],
				[{ q: `  ${T.toUpperCase()} ALPHA ` }, ["alpha", "alpha2"]],
				[{ q: "100%_" }, ["gamma"]],
				[{ q: "%" }, ["gamma"]],
				[{ q: "_" }, ["gamma"]],
				[{ q: "partner" }, ["delta"]],
				[{ q: `${T} org a` }, ["alpha", "beta"]],
				[{ q: "will text" }, ["beta"]],
				[{ q: `${T}-BULK` }, ["beta", "gamma", "zz"]],
				[{ q: "@example.test" }, ["zz"]],
				[{ statuses: ["committed"] }, ["alpha"]],
				[
					{ statuses: ["committed", "prospect"], q: T },
					["alpha", "alpha2", "beta", "gamma", "zz", "delta"],
				],
				[{ statuses: ["nonsense"] }, []],
				[{ pocs: ["Will Text"] }, ["beta"]],
				[{ tags: ["VIP"] }, ["alpha", "alpha2"]],
				[
					{ tags: ["vip", `${T}-bulk`], q: T },
					["alpha", "alpha2", "beta", "gamma", "zz"],
				],
				[{ orgs: [orgIds.A] }, ["alpha", "beta"]],
				[{ orgs: [orgIds.A, orgIds.C], q: T }, ["alpha", "beta", "delta"]],
				[{ orgs: ["not-an-id"] }, []],
				[{ orgs: [""], q: T }, ["alpha2", "zz"]],
				[{ q: T, tags: ["VIP"], statuses: ["prospect"] }, ["alpha2"]],
			];
			for (const [filter, names] of cases) {
				const matched = await contactTargetIds(db(), { filter, except: [] });
				const got = matched.filter((id) => fixture.has(id)).sort();
				expect({ filter, got }).toEqual({ filter, got: byId(...names) });
			}
		});

		it("reads every live contact for the assistant, with last touch", async () => {
			const everyone = await caller().contacts.all();
			const mine = everyone.filter((r) => Object.values(ids).includes(r.id));
			expect(mine.map((r) => r.id).sort()).toEqual(
				byId("alpha", "alpha2", "beta", "gamma", "zz", "delta"),
			);
			expect(mine.find((r) => r.id === ids.alpha)?.lastTouch).toBeTruthy();
			expect(mine.find((r) => r.id === ids.beta)?.lastTouch).toBeNull();
			const orgs = await caller().organizations.all();
			expect(
				orgs
					.filter((o) => Object.values(orgIds).includes(o.id))
					.map((o) => [o.name.slice(-1), o.contacts]),
			).toEqual([
				["A", 2],
				["B", 1],
				["C", 1],
			]);
		});

		it("tags everybody the filter matches less the unticked, and nobody else", async () => {
			await caller().contacts.addTag({
				target: {
					filter: { q: `${T} `, tags: [`${T}-bulk`] },
					except: [ids.zz],
				},
				tag: `${T}-done`,
			});
			const tagged = await db()
				.select({ id: contact.id, tags: contact.tags })
				.from(contact)
				.where(inArray(contact.id, Object.values(ids)));
			const got = tagged
				.filter((r) => r.tags.includes(`${T}-done`))
				.map((r) => r.id)
				.sort();
			expect(got).toEqual(byId("beta", "gamma"));
		});
	});

	describe("organizations", () => {
		const page = (
			sort: { key: "people"; dir: "asc" | "desc" } | null,
			limit: number,
		) =>
			everyPage((cursor) =>
				caller().organizations.list({ q: T, sort, cursor, limit }),
			).then((rows) => rows.map((r) => [r.name.slice(-1), r.contacts]));

		it("pages by name, and by people with the name order inside a tie", async () => {
			for (const limit of [1, 2, 10]) {
				expect(await page(null, limit)).toEqual([
					["A", 2],
					["B", 1],
					["C", 1],
				]);
				expect(await page({ key: "people", dir: "desc" }, limit)).toEqual([
					["A", 2],
					["B", 1],
					["C", 1],
				]);
				expect(await page({ key: "people", dir: "asc" }, limit)).toEqual([
					["B", 1],
					["C", 1],
					["A", 2],
				]);
			}
		});

		it("searches the domain too, and counts", async () => {
			const first = await caller().organizations.list({ q: `${T} org b` });
			expect(first.rows.map((r) => r.id)).toEqual([orgIds.B]);
			expect(first.counts?.matching).toBe(1);
			expect(
				await organizationTargetIds(db(), {
					filter: { kind: "company", q: `${T} org` },
					except: [],
				}).then((x) => x.sort()),
			).toEqual(Object.values(orgIds).sort());
		});

		it("deletes the organizations the filter matches less the unticked", async () => {
			const out = await caller().organizations.removeMany({
				target: {
					filter: { kind: "company", q: `${T} org` },
					except: [orgIds.A, orgIds.B],
				},
			});
			expect(out).toEqual({ deleted: 1 });
			const left = await db()
				.select({ id: organization.id })
				.from(organization)
				.where(like(organization.name, `${T} %`));
			expect(left.map((r) => r.id).sort()).toEqual([orgIds.A, orgIds.B].sort());
		});
	});

	describe("applications", () => {
		const cycle = { program: T, cycle: "One" };
		const tied = () =>
			[ids.alpha, ids.alpha2].sort((a, b) => (appOf[a] < appOf[b] ? -1 : 1));
		const page = (
			sort: { key: "submitted" | "lastTouch"; dir: "asc" | "desc" } | null,
			limit: number,
			extra: { q?: string; stages?: ["interview"] } = {},
		) =>
			everyPage((cursor) =>
				caller().applications.review({
					...cycle,
					...extra,
					sort,
					cursor,
					limit,
				}),
			).then((rows) => rows.map((r) => r.contactId));

		it("pages first come first, the unsubmitted last, and sorts by date either way", async () => {
			for (const limit of [1, 2, 5]) {
				expect(await page(null, limit)).toEqual([
					ids.gamma,
					...tied(),
					ids.beta,
					ids.zz,
				]);
				expect(await page({ key: "submitted", dir: "desc" }, limit)).toEqual([
					...tied(),
					ids.gamma,
					ids.beta,
					ids.zz,
				]);
				expect(await page({ key: "lastTouch", dir: "desc" }, limit)).toEqual([
					...tied(),
					ids.gamma,
					ids.beta,
					ids.zz,
				]);
			}
		});

		it("narrows by stage and counts per stage across the cycle", async () => {
			expect(await page(null, 2, { stages: ["interview"] })).toEqual([
				ids.gamma,
			]);
			const first = await caller().applications.review({
				...cycle,
				stages: ["interview"],
			});
			expect(first.counts).toEqual({
				matching: 1,
				total: 5,
				byStage: { applied: 4, interview: 1 },
			});
		});

		it("moves the applications the filter matches less the unticked", async () => {
			await caller().applications.setStages({
				target: {
					filter: { ...cycle, q: "alpha" },
					except: [appOf[ids.alpha2]],
				},
				stage: "reviewing",
			});
			const rows = await caller().applications.review(cycle);
			expect(
				rows.rows
					.filter((r) => r.stage === "reviewing")
					.map((r) => r.contactId)
					.sort(),
			).toEqual([ids.alpha]);
		});

		it("reads one row by id", async () => {
			const [row] = (await caller().applications.review({ ...cycle, limit: 1 }))
				.rows;
			expect(await caller().applications.reviewRow({ id: row.id })).toEqual(
				row,
			);
		});
	});
});
