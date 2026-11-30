import * as schema from "@/db/schema";
import { buildRows } from "@/lib/application-import";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyPlan, planImport } from "./application-import";
import type { Classified } from "./classify-names";
import { resolveNames } from "./organization-names";
import { applyTidy, planTidy } from "./organization-tidy";
import { RUN, describeDb, testCaller, testDb } from "./test-db";

const { contact, experience, organization } = schema;
const db = testDb;
const domain = `${RUN}.test`;
const HOUSE = `House ${RUN}`;
const n = (name: string) => `${name} ${RUN}`;

const ANSWERS: Record<string, Classified> = {
	[n("Ramp Financial")]: [{ name: n("Ramp"), domain: "ramp.com" }],
	[`${n("Loom")} and ${n("Mill")}`]: [
		{ name: n("Loom"), domain: null },
		{ name: n("Mill"), domain: null },
	],
	[n("Still deciding")]: [],
	[n("tqoiejptoqw")]: [],
	[n("No job yet")]: [],
	[n("Acme Robotics")]: [{ name: n("Acme"), domain: "acme.example" }],
	[n("Acme")]: [{ name: n("Acme"), domain: "acme.example" }],
	[n("UPenn")]: [
		{ name: n("University of Pennsylvania"), domain: "upenn.edu" },
	],
	[n("Penn")]: [{ name: n("University of Pennsylvania"), domain: "upenn.edu" }],
};

const realFetch = globalThis.fetch;

let asked: string[][] = [];

function model(status = 200) {
	return vi.fn(async (url: string | URL, init?: RequestInit) => {
		if (!String(url).startsWith("https://api.openai.com/"))
			return realFetch(url, init);
		if (!String(url).endsWith("/v1/responses"))
			return new Response("off", { status: 503 });
		const { input } = JSON.parse(String(init?.body));
		const { strings } = JSON.parse(input) as {
			strings: Array<{ i: number; text: string }>;
		};
		asked.push(strings.map((s) => s.text));
		if (status !== 200) return new Response("no", { status });
		const results = strings.map(({ i, text }) => ({
			i,
			organizations: ANSWERS[text] ?? [{ name: text, domain: null }],
		}));
		return Response.json({
			status: "completed",
			output: [
				{
					type: "message",
					content: [{ type: "output_text", text: JSON.stringify({ results }) }],
				},
			],
		});
	});
}

const mine = sql`${contact.email} like ${`%@${domain}`}`;

const caller = testCaller;

function withEmbeddings() {
	const answer = model();
	vi.stubGlobal(
		"fetch",
		vi.fn(async (url: string | URL, init?: RequestInit) => {
			if (!String(url).endsWith("/v1/embeddings")) return answer(url, init);
			const { input } = JSON.parse(String(init?.body)) as { input: string[] };
			return Response.json({
				data: input.map((_, index) => ({
					index,
					embedding: Array(schema.EMBEDDING_DIMENSIONS).fill(0.01),
				})),
			});
		}),
	);
}

async function entriesOf(email: string) {
	return db()
		.select({ org: organization.name, name: experience.name })
		.from(experience)
		.innerJoin(contact, eq(contact.id, experience.contactId))
		.leftJoin(organization, eq(organization.id, experience.organizationId))
		.where(eq(contact.email, `${email}@${domain}`))
		.orderBy(organization.name);
}

async function ours() {
	return db()
		.select({ name: organization.name, aliases: organization.aliases })
		.from(organization)
		.where(sql`${organization.name} like ${`%${RUN}%`}`)
		.orderBy(organization.name);
}

async function importCells(
	cells: Array<[email: string, company: string, university?: string]>,
) {
	const { rows } = buildRows(
		[
			["Email", "Company", "University"],
			...cells.map(([e, c, u]) => [`${e}@${domain}`, c, u ?? ""]),
		],
		["email", "organization", "university"],
	);
	const input = { program: HOUSE, cycle: "Fall", last: false, rows };
	const dry = await planImport(db(), input);
	const written = await applyPlan(db(), await planImport(db(), input), "");
	return { dry: dry.summary, written };
}

async function person(
	who: string,
	entry: Partial<typeof experience.$inferInsert> & {
		kind: "work" | "education";
	},
) {
	const [row] = await db()
		.insert(contact)
		.values({ email: `${who}@${domain}` })
		.returning({ id: contact.id });
	await db()
		.insert(experience)
		.values({ ...entry, contactId: row.id });
}

async function orgOf(email: string) {
	const [row] = await db()
		.select({ id: organization.id, company: contact.company })
		.from(contact)
		.leftJoin(organization, eq(organization.id, contact.organizationId))
		.where(eq(contact.email, `${email}@${domain}`));
	return row;
}

describeDb("organization names (database)", () => {
	beforeEach(() => {
		asked = [];
		vi.stubEnv("OPENAI_API_KEY", "sk-test");
		vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
		vi.stubGlobal("fetch", model());
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		vi.unstubAllGlobals();
		await db().delete(contact).where(mine);
		await db()
			.delete(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`);
	});

	it("asks once for a spelling, then reads it from the alias", async () => {
		const [ramp] = await db()
			.insert(organization)
			.values({ name: n("Ramp") })
			.returning({ id: organization.id });

		const first = await importCells([["ada", n("Ramp Financial")]]);
		expect(first.dry.companies).toEqual({
			matched: [n("Ramp")],
			created: [],
			nothing: 0,
			unchecked: 0,
		});
		expect(asked.flat()).toEqual([n("Ramp Financial"), n("Ramp Financial")]);
		expect((await orgOf("ada")).id).toBe(ramp.id);
		const [stored] = await db()
			.select({ aliases: organization.aliases })
			.from(organization)
			.where(eq(organization.id, ramp.id));
		expect(stored.aliases).toEqual([n("Ramp Financial")]);

		asked = [];
		await importCells([["bob", `  ${n("ramp financial")}. `]]);
		expect(asked).toEqual([]);
		expect((await orgOf("bob")).id).toBe(ramp.id);
	});

	it("files each of several companies, the first as current, and makes no 'X and Y'", async () => {
		const cell = `${n("Loom")} and ${n("Mill")}`;
		const resolved = await resolveNames(db(), "company", [cell]);
		expect(resolved.names.get(cell)?.map((o) => o.name)).toEqual([
			n("Loom"),
			n("Mill"),
		]);

		const { written } = await importCells([["ada", cell]]);
		expect(written.companies.created).toEqual([n("Loom"), n("Mill")]);
		const made = await db()
			.select({ id: organization.id, name: organization.name })
			.from(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`)
			.orderBy(organization.name);
		expect(made.map((m) => m.name)).toEqual([n("Loom"), n("Mill")]);
		expect(await orgOf("ada")).toEqual({ id: made[0].id, company: n("Loom") });
		const entries = await db()
			.select({
				org: experience.organizationId,
				startOn: experience.startOn,
				cycle: experience.cycle,
			})
			.from(experience)
			.innerJoin(contact, eq(contact.id, experience.contactId))
			.where(mine)
			.orderBy(experience.createdAt);
		expect(entries).toEqual([
			{ org: made[1].id, startOn: null, cycle: "Fall" },
			{ org: made[0].id, startOn: null, cycle: "Fall" },
		]);
	});

	it("links what a run without the model kept as text, once the model reads it", async () => {
		const cell = `${n("Loom")} and ${n("Mill")}`;
		vi.stubEnv("OPENAI_API_KEY", "");
		const unchecked = await importCells([["ada", cell]]);
		expect(unchecked.written.experiences).toEqual({
			added: 1,
			dated: 0,
			linked: 0,
		});
		expect(await orgOf("ada")).toEqual({ id: null, company: cell });

		vi.stubEnv("OPENAI_API_KEY", "sk-test");
		const checked = await importCells([["ada", cell]]);
		expect(checked.written.experiences).toEqual({
			added: 1,
			dated: 0,
			linked: 1,
		});
		const names = await db()
			.select({ name: organization.name, entry: experience.name })
			.from(experience)
			.innerJoin(contact, eq(contact.id, experience.contactId))
			.leftJoin(organization, eq(organization.id, experience.organizationId))
			.where(mine)
			.orderBy(organization.name);
		expect(names).toEqual([
			{ name: n("Loom"), entry: null },
			{ name: n("Mill"), entry: null },
		]);
		expect((await orgOf("ada")).company).toBe(n("Loom"));

		const again = await importCells([["ada", cell]]);
		expect(again.written.experiences).toEqual({
			added: 0,
			dated: 0,
			linked: 0,
		});
	});

	it("keeps gibberish, blanks and sentences as text, with no record", async () => {
		const { dry } = await importCells([
			["ada", "N/A"],
			["bob", n("Still deciding")],
			["cy", n("tqoiejptoqw")],
		]);
		expect(dry.companies).toEqual({
			matched: [],
			created: [],
			nothing: 3,
			unchecked: 0,
		});
		expect(asked.flat()).not.toContain("N/A");
		for (const [who, text] of [
			["ada", null],
			["bob", n("Still deciding")],
			["cy", n("tqoiejptoqw")],
		]) {
			expect(await orgOf(who as string)).toEqual({ id: null, company: text });
		}
		const made = await db()
			.select({ id: organization.id })
			.from(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`);
		expect(made).toEqual([]);
	});

	it("keeps the text and makes nothing when the model refuses, and says so", async () => {
		vi.stubGlobal("fetch", model(429));
		const { dry, written } = await importCells([["ada", n("Ramp Financial")]]);
		expect(dry.companies).toEqual({
			matched: [],
			created: [],
			nothing: 0,
			unchecked: 1,
		});
		expect(written).toEqual(dry);
		expect(await orgOf("ada")).toEqual({
			id: null,
			company: n("Ramp Financial"),
		});
	});

	it("keeps the text with no key at all", async () => {
		vi.stubEnv("OPENAI_API_KEY", "");
		const { written } = await importCells([["ada", n("Ramp Financial")]]);
		expect(written.companies.unchecked).toBe(1);
		expect(asked).toEqual([]);
	});

	it("links a typed university to its record", async () => {
		await importCells([
			["ada", "", n("UPenn")],
			["bob", "", n("Penn")],
		]);
		const rows = await db()
			.select({ university: contact.university, record: organization.name })
			.from(contact)
			.leftJoin(organization, eq(organization.id, contact.universityId))
			.where(mine)
			.orderBy(contact.email);
		expect(rows).toEqual([
			{ university: n("UPenn"), record: n("University of Pennsylvania") },
			{ university: n("Penn"), record: n("University of Pennsylvania") },
		]);
	});

	it("merges records that are one company, moving their people", async () => {
		const [acme, robotics] = await db()
			.insert(organization)
			.values([
				{ name: n("Acme"), notes: "First" },
				{ name: n("Acme Robotics"), notes: "Second" },
			])
			.returning({ id: organization.id });
		await person("ada", { kind: "work", organizationId: acme.id });
		await person("bob", { kind: "work", organizationId: acme.id });
		await person("cy", { kind: "work", organizationId: robotics.id });

		const plan = await planTidy(db(), "company");
		const ours = {
			...plan,
			groups: plan.groups.filter((g) => g.members.some((m) => m.includes(RUN))),
			remove: [],
		};
		expect(ours.groups).toEqual([
			expect.objectContaining({
				name: n("Acme"),
				domain: "acme.example",
				keepId: acme.id,
				mergeIds: [robotics.id],
				fillsDomain: true,
			}),
		]);

		const done = await applyTidy(db(), ours);
		expect(done).toMatchObject({ merged: 1, renamed: 0, domains: 1 });
		expect((await orgOf("cy")).id).toBe(acme.id);
		const left = await db()
			.select({
				id: organization.id,
				domain: organization.domain,
				notes: organization.notes,
				aliases: organization.aliases,
			})
			.from(organization)
			.where(inArray(organization.id, [acme.id, robotics.id]));
		expect(left).toEqual([
			{
				id: acme.id,
				domain: "acme.example",
				notes: "First\n\nSecond",
				aliases: [n("Acme Robotics")],
			},
		]);

		expect(await applyTidy(db(), ours)).toMatchObject({ merged: 0 });
	});

	it("deletes a record that names no company, its people keeping the text", async () => {
		const [junk] = await db()
			.insert(organization)
			.values({ name: n("No job yet") })
			.returning({ id: organization.id });
		await person("ada", { kind: "work", organizationId: junk.id });

		const plan = await planTidy(db(), "company");
		const ours = {
			...plan,
			groups: [],
			remove: plan.remove.filter((r) => r.name.includes(RUN)),
		};
		expect(ours.remove).toEqual([{ id: junk.id, name: n("No job yet") }]);
		expect(await applyTidy(db(), ours)).toMatchObject({ removed: 1 });
		expect(await orgOf("ada")).toEqual({ id: null, company: n("No job yet") });
	});

	it("links unlinked university text in the backfill", async () => {
		await person("ada", { kind: "education", name: n("UPenn") });
		await person("bob", { kind: "education", name: n("Penn") });
		const plan = await planTidy(db(), "university");
		const ours = {
			...plan,
			groups: plan.groups.filter((g) => g.texts.some((t) => t.includes(RUN))),
			remove: [],
		};
		expect(ours.groups).toEqual([
			expect.objectContaining({
				name: n("University of Pennsylvania"),
				keepId: null,
				texts: expect.arrayContaining([n("UPenn"), n("Penn")]),
			}),
		]);
		expect(await applyTidy(db(), ours)).toMatchObject({
			created: 1,
			linked: 2,
		});
		const rows = await db()
			.select({ record: organization.name })
			.from(contact)
			.innerJoin(organization, eq(organization.id, contact.universityId))
			.where(mine);
		expect(rows.map((r) => r.record)).toEqual([
			n("University of Pennsylvania"),
			n("University of Pennsylvania"),
		]);
	});

	it("files a typed name for several companies as one entry each, and leaves no record with nobody at it", async () => {
		await caller().contacts.create({
			email: `ada@${domain}`,
			experiences: [
				{
					kind: "work",
					name: `${n("Loom")} and ${n("Mill")}`,
					title: "Founder",
				},
			],
		});
		expect(await entriesOf("ada")).toEqual([
			{ org: n("Loom"), name: null },
			{ org: n("Mill"), name: null },
		]);
	});

	it("makes a new company once for two stints at it", async () => {
		await caller().contacts.create({
			email: `ada@${domain}`,
			experiences: [
				{ kind: "work", name: n("Acme"), title: "Intern", endOn: "2024" },
				{ kind: "work", name: n("Acme Robotics"), title: "Engineer" },
			],
		});
		expect(await ours()).toEqual([
			{ name: n("Acme"), aliases: [n("Acme Robotics")] },
		]);
		expect(await entriesOf("ada")).toHaveLength(2);
	});

	it("writes a contact with its entries or not at all", async () => {
		await expect(
			caller().contacts.create({
				email: `ada@${domain}`,
				experiences: [
					{ kind: "work", organizationId: crypto.randomUUID(), title: "Gone" },
				],
			}),
		).rejects.toThrow();
		const [left] = await db()
			.select({ id: contact.id })
			.from(contact)
			.where(mine);
		expect(left).toBeUndefined();
	});

	it("adds no second company that differs only in case", async () => {
		const first = await caller().organizations.create({ name: n("Ramp") });
		const again = await caller().organizations.create({
			name: ` ${n("ramp")}, Inc.`,
		});
		expect(again.id).toBe(first.id);
		expect((await ours()).map((o) => o.name)).toEqual([n("Ramp")]);
	});

	it("keeps the spelling the model mapped to a record on file, so it is not asked twice", async () => {
		const [ramp] = await db()
			.insert(organization)
			.values({ name: n("Ramp") })
			.returning({ id: organization.id });
		const found = await caller().organizations.resolve({
			name: n("Ramp Financial"),
			kind: "company",
		});
		expect(found).toEqual({ id: ramp.id, name: n("Ramp"), created: false });
		expect(await ours()).toEqual([
			{ name: n("Ramp"), aliases: [n("Ramp Financial")] },
		]);
		asked = [];
		await caller().organizations.resolve({
			name: n("Ramp Financial"),
			kind: "company",
		});
		expect(asked).toEqual([]);
	});

	it("refuses to pick one of several companies for a single field, and makes none", async () => {
		await expect(
			caller().organizations.resolve({
				name: `${n("Loom")} and ${n("Mill")}`,
				kind: "company",
			}),
		).rejects.toThrow("Add them one at a time.");
		expect(await ours()).toEqual([]);
	});

	it("does not let an edit turn a company into a university", async () => {
		const made = await caller().organizations.create({ name: n("Acme") });
		const edit = { id: made.id, notes: "Edited", kind: "university" };
		const row = await caller().organizations.update(edit);
		expect([row.kind, row.notes]).toEqual(["company", "Edited"]);
	});

	it("lists a university's people in its search document, past ones included", async () => {
		withEmbeddings();
		await importCells([["ada", "", n("UPenn")]]);
		const [penn] = await db()
			.select({ id: organization.id, text: organization.embeddingText })
			.from(organization)
			.where(eq(organization.name, n("University of Pennsylvania")));
		expect(penn.text).toContain(`People: ada@${domain}`);

		await person("bob", {
			kind: "education",
			organizationId: penn.id,
			endOn: "2019",
		});
		await caller().organizations.update({
			id: penn.id,
			name: n("Penn State of Mind"),
		});
		const [renamed] = await db()
			.select({ text: organization.embeddingText })
			.from(organization)
			.where(eq(organization.id, penn.id));
		expect(renamed.text).toContain(`bob@${domain}`);
		const [bob] = await db()
			.select({ text: contact.embeddingText })
			.from(contact)
			.where(eq(contact.email, `bob@${domain}`));
		expect(bob.text).toContain(`University: ${n("Penn State of Mind")}`);
	});
});
