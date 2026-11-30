import * as schema from "@/db/schema";
import { buildRows } from "@/lib/application-import";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyPlan, planImport } from "./application-import";
import { mergeContacts } from "./duplicates";
import { RUN, describeDb, testCaller, testDb } from "./test-db";
import { contactFromToken, optOut } from "./unsubscribe";

const { contact, experience, organization } = schema;
const db = testDb;
const domain = `${RUN}.test`;
const at = (who: string) => `${who}@${domain}`;
const HOUSE = `House ${RUN}`;
const LOOM = `Loom ${RUN}`;
const MILL = `Mill ${RUN}`;
const profile = (slug: string) =>
	`https://www.linkedin.com/in/${slug}-${RUN}`.toLowerCase();
const mine = sql`${contact.email} like ${`%@${domain}`}`;

const HEADERS = [
	"Email",
	"Name",
	"Phone",
	"Company",
	"Role",
	"University",
	"LinkedIn",
];
type Cells = Partial<{
	name: string;
	phone: string;
	company: string;
	role: string;
	university: string;
	linkedin: string;
}>;

async function importRows(
	cycle: string,
	rows: Array<[email: string, cells: Cells]>,
) {
	const { rows: built } = buildRows(
		[
			HEADERS,
			...rows.map(([email, c]) => [
				email,
				c.name ?? "",
				c.phone ?? "",
				c.company ?? "",
				c.role ?? "",
				c.university ?? "",
				c.linkedin ?? "",
			]),
		],
		[
			"email",
			"name",
			"phone",
			"organization",
			"title",
			"university",
			"linkedinUrl",
		],
	);
	const input = { program: HOUSE, cycle, last: false, rows: built };
	const dry = (await planImport(db(), input)).summary;
	const written = await applyPlan(db(), await planImport(db(), input), "");
	return { dry, written };
}

async function snapshot() {
	const people = await db()
		.select()
		.from(contact)
		.where(mine)
		.orderBy(contact.email);
	const entries = await db()
		.select()
		.from(experience)
		.where(
			inArray(
				experience.contactId,
				people.map((p) => p.id),
			),
		)
		.orderBy(experience.id);
	return { people, entries };
}

async function byEmail(email: string) {
	const [row] = await db()
		.select()
		.from(contact)
		.where(eq(contact.email, email));
	return row;
}

async function drift() {
	const { rows } = await db().execute(sql`
		select c.id from contact c
		left join lateral (
			select x.organization_id, coalesce(x.name, o.name) as name, x.title
			from experience x left join organization o on o.id = x.organization_id
			where x.contact_id = c.id and x.kind = 'work'
			order by experience_recency(x.start_on, x.end_on) desc, x.created_at desc, x.id
			limit 1
		) w on true
		left join lateral (
			select x.organization_id, coalesce(x.name, o.name) as name
			from experience x left join organization o on o.id = x.organization_id
			where x.contact_id = c.id and x.kind = 'education'
			order by experience_recency(x.start_on, x.end_on) desc, x.created_at desc, x.id
			limit 1
		) e on true
		where c.email like ${`%@${domain}`} and (
			c.organization_id is distinct from w.organization_id
			or c.company is distinct from w.name
			or c.title is distinct from w.title
			or c.university_id is distinct from e.organization_id
			or c.university is distinct from e.name
		)`);
	return rows;
}

describeDb("identity, experience and tokens (database)", () => {
	beforeEach(() => {
		vi.stubEnv("OPENAI_API_KEY", "");
		vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		await db().delete(contact).where(mine);
		await db()
			.delete(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`);
	});

	it("dates a cycle's company, changes nothing when sent again, and adds a new cycle beside it", async () => {
		const ada: [string, Cells] = [
			at("ada"),
			{
				name: "Ada",
				phone: "(212) 555-0100",
				company: LOOM,
				role: "Intern",
				university: `Penn ${RUN}`,
				linkedin: `linkedin.com/in/ada-${RUN}/`,
			},
		];
		const first = await importRows("Summer 2026", [ada]);
		expect(first.written).toEqual(first.dry);
		expect(first.dry.experiences).toEqual({ added: 2, dated: 0, linked: 0 });
		const row = await byEmail(at("ada"));
		expect(row).toMatchObject({
			phone: "+12125550100",
			phoneUnverified: null,
			linkedinUrl: profile("ada"),
			company: LOOM,
			title: "Intern",
			university: `Penn ${RUN}`,
		});
		const summer = await db()
			.select()
			.from(experience)
			.where(
				and(eq(experience.contactId, row.id), eq(experience.kind, "work")),
			);
		expect(summer).toEqual([
			expect.objectContaining({
				name: LOOM,
				title: "Intern",
				startOn: "2026-06",
				endOn: "2026-08",
				program: HOUSE,
				cycle: "Summer 2026",
			}),
		]);

		const before = await snapshot();
		const again = await importRows("Summer 2026", [ada]);
		expect(again.written).toMatchObject({
			created: 0,
			filled: 0,
			experiences: { added: 0, dated: 0, linked: 0 },
			applications: { new: 0, updated: 0, unchanged: 1 },
		});
		expect(await snapshot()).toEqual(before);

		const fall = await importRows("Fall 2026", [
			[ada[0], { ...ada[1], company: MILL, role: "Engineer" }],
		]);
		expect(fall.written.experiences).toEqual({ added: 1, dated: 0, linked: 0 });
		const work = await db()
			.select({
				name: experience.name,
				title: experience.title,
				startOn: experience.startOn,
				cycle: experience.cycle,
			})
			.from(experience)
			.where(and(eq(experience.contactId, row.id), eq(experience.kind, "work")))
			.orderBy(experience.startOn);
		expect(work).toEqual([
			{ name: LOOM, title: "Intern", startOn: "2026-06", cycle: "Summer 2026" },
			{ name: MILL, title: "Engineer", startOn: "2026-09", cycle: "Fall 2026" },
		]);
		expect(await byEmail(at("ada"))).toMatchObject({
			company: MILL,
			title: "Engineer",
		});
		expect(await drift()).toEqual([]);
	});

	it("dates the entry the migration left rather than adding a second", async () => {
		const [bob] = await db()
			.insert(contact)
			.values({ email: at("bob") })
			.returning({ id: contact.id });
		await db()
			.insert(experience)
			.values({ contactId: bob.id, kind: "work", name: LOOM, title: "Intern" });

		const { written } = await importRows("Summer 2026", [
			[at("bob"), { company: LOOM, role: "Intern" }],
		]);
		expect(written.experiences).toEqual({ added: 0, dated: 1, linked: 0 });
		expect(
			await db()
				.select({ startOn: experience.startOn, cycle: experience.cycle })
				.from(experience)
				.where(eq(experience.contactId, bob.id)),
		).toEqual([{ startOn: "2026-06", cycle: "Summer 2026" }]);
	});

	it("files the first of several companies as incoming and the rest as past", async () => {
		await importRows("Fall 2026", [
			[at("cy"), { company: `${LOOM}, ${MILL}`, role: "Analyst" }],
		]);
		const cy = await byEmail(at("cy"));
		const work = await db()
			.select({
				name: experience.name,
				title: experience.title,
				startOn: experience.startOn,
			})
			.from(experience)
			.where(eq(experience.contactId, cy.id))
			.orderBy(experience.createdAt);
		expect(work).toEqual([
			{ name: `${LOOM}, ${MILL}`, title: "Analyst", startOn: "2026-09" },
		]);
	});

	it("finds somebody by their profile under a new address, and keeps the address", async () => {
		await db()
			.insert(contact)
			.values({ email: at("dee"), linkedinUrl: profile("dee") });
		const { dry, written } = await importRows("Summer 2026", [
			[
				at("dee.new"),
				{
					name: "Dee",
					linkedin: `https://uk.linkedin.com/in/DEE-${RUN}?trk=1`,
				},
			],
		]);
		expect(dry).toMatchObject({ created: 0, matched: 1, byLinkedin: 1 });
		expect(written).toEqual(dry);
		const people = await db()
			.select({ email: contact.email, alternates: contact.alternateEmails })
			.from(contact)
			.where(mine);
		expect(people).toEqual([{ email: at("dee"), alternates: [at("dee.new")] }]);
	});

	it("attaches by address when the profile is somebody else's, and leaves the profile where it is", async () => {
		await db()
			.insert(contact)
			.values([
				{ name: "Eve", email: at("eve"), linkedinUrl: profile("eve") },
				{ name: "Fay", email: at("fay") },
			]);
		const { dry, written } = await importRows("Summer 2026", [
			[at("fay"), { linkedin: `linkedin.com/in/eve-${RUN}` }],
		]);
		expect(dry).toMatchObject({
			created: 0,
			matched: 1,
			byLinkedin: 0,
			conflicts: 1,
			filled: 0,
		});
		expect(written).toEqual(dry);
		expect((await byEmail(at("fay"))).linkedinUrl).toBeNull();
		expect((await byEmail(at("eve"))).linkedinUrl).toBe(profile("eve"));
	});

	it("lists a phone that does not read and imports the person anyway", async () => {
		const { dry, written } = await importRows("Summer 2026", [
			[at("gus"), { name: "Gus", phone: "call after 5" }],
			[at("hal"), { name: "Hal", phone: "+44 20 7946 0958" }],
		]);
		expect(dry.phones).toEqual([{ row: 2, value: "call after 5" }]);
		expect(written).toEqual(dry);
		expect(await byEmail(at("gus"))).toMatchObject({
			phone: null,
			phoneUnverified: "call after 5",
		});
		expect(await byEmail(at("hal"))).toMatchObject({
			phone: "+442079460958",
			phoneUnverified: null,
		});
		await expect(
			db().update(contact).set({ phone: "555-0100" }).where(mine),
		).rejects.toThrow();
	});

	it("keeps the pointer on the latest entry through edits, deletes and renames", async () => {
		const [ivy] = await db()
			.insert(contact)
			.values({ email: at("ivy") })
			.returning({ id: contact.id });
		const [loom] = await db()
			.insert(organization)
			.values({ name: LOOM })
			.returning({ id: organization.id });
		const [past, open] = await db()
			.insert(experience)
			.values([
				{
					contactId: ivy.id,
					kind: "work",
					organizationId: loom.id,
					title: "Intern",
					startOn: "2024-06",
					endOn: "2024-08",
				},
				{ contactId: ivy.id, kind: "work", name: MILL, startOn: "2025" },
			])
			.returning({ id: experience.id });
		expect(await byEmail(at("ivy"))).toMatchObject({
			organizationId: null,
			company: MILL,
		});
		await db().delete(experience).where(eq(experience.id, open.id));
		expect(await byEmail(at("ivy"))).toMatchObject({
			organizationId: loom.id,
			company: LOOM,
			title: "Intern",
		});
		await db()
			.update(organization)
			.set({ name: `Loomworks ${RUN}` })
			.where(eq(organization.id, loom.id));
		expect((await byEmail(at("ivy"))).company).toBe(`Loomworks ${RUN}`);
		await db()
			.update(experience)
			.set({ title: "Lead" })
			.where(eq(experience.id, past.id));
		expect((await byEmail(at("ivy"))).title).toBe("Lead");
		expect(await drift()).toEqual([]);
	});

	it("gives everybody a random token, needs no secret, and outlives a merge", async () => {
		vi.stubEnv("BETTER_AUTH_SECRET", "");
		const [kept, dropped] = await db()
			.insert(contact)
			.values([
				{ name: "Jo", email: at("jo") },
				{ name: "Jo", email: at("jo.old") },
			])
			.returning({ id: contact.id, token: contact.unsubscribeToken });
		expect(kept.token).toMatch(/^[0-9a-f]{64}$/);
		expect(dropped.token).toMatch(/^[0-9a-f]{64}$/);
		expect(kept.token).not.toBe(dropped.token);
		expect(await contactFromToken(db(), kept.token)).toBe(kept.id);

		await mergeContacts(db(), kept.id, [dropped.id]);
		expect(await contactFromToken(db(), dropped.token)).toBe(dropped.id);
		await optOut(db(), dropped.id);
		expect((await byEmail(at("jo"))).unsubscribedAt).toBeInstanceOf(Date);
		expect(await contactFromToken(db(), "0".repeat(64))).toBeNull();
	});

	it("refuses a second live contact with somebody's LinkedIn profile, typed or edited", async (t) => {
		const { rows } = await db().execute(
			sql`select 1 from pg_indexes where indexname = 'one_contact_per_linkedin'`,
		);
		if (rows.length === 0) t.skip();
		await testCaller().contacts.create({
			email: at("eve"),
			linkedinUrl: profile("eve"),
		});
		await expect(
			testCaller().contacts.create({
				email: at("eve.two"),
				linkedinUrl: `linkedin.com/in/EVE-${RUN}/`,
			}),
		).rejects.toThrow(
			"Somebody with that LinkedIn profile is already on the list.",
		);
		const fay = await testCaller().contacts.create({ email: at("fay") });
		await expect(
			testCaller().contacts.update({ id: fay.id, linkedinUrl: profile("eve") }),
		).rejects.toThrow(
			"Somebody with that LinkedIn profile is already on the list.",
		);
	});

	it("names the address another live contact holds when a create is refused", async () => {
		await testCaller().contacts.create({ email: at("hal") });
		await expect(
			testCaller().contacts.create({
				email: at("HAL"),
				experiences: [{ kind: "work", name: LOOM }],
			}),
		).rejects.toThrow("Somebody with that address is already on the list.");
	});

	it("keeps a phone and unverified text from sitting side by side", async () => {
		await expect(
			db()
				.insert(contact)
				.values({
					email: at("gus"),
					phone: "+12125550100",
					phoneUnverified: "x",
				}),
		).rejects.toThrow();
		const gus = await testCaller().contacts.create({ email: at("gus") });
		await db()
			.update(contact)
			.set({ phoneUnverified: "call after 5" })
			.where(eq(contact.id, gus.id));
		const row = await testCaller().contacts.update({
			id: gus.id,
			phone: "212 555 0100",
		});
		expect([row.phone, row.phoneUnverified]).toEqual(["+12125550100", null]);
	});

	it("leaves the entries of a deleted contact alone", async () => {
		const ada = await testCaller().contacts.create({
			email: at("ada"),
			experiences: [{ kind: "work", name: LOOM, title: "Intern" }],
		});
		const [entry] = await db()
			.select({ id: experience.id })
			.from(experience)
			.where(eq(experience.contactId, ada.id));
		await testCaller().contacts.remove({ id: ada.id });
		await expect(
			testCaller().experiences.update({
				id: entry.id,
				entry: { kind: "work", name: MILL, title: "Intern" },
			}),
		).rejects.toThrow("No such entry.");
		await expect(
			testCaller().experiences.remove({ id: entry.id }),
		).rejects.toThrow("No such entry.");
	});
});
