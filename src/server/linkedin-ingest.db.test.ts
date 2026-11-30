import * as schema from "@/db/schema";
import { PROFILE_UPDATED } from "@/lib/linkedin-profile";
import { and, eq, inArray, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { recordPull } from "./linkedin-fetch";
import { ingestProfile } from "./linkedin-ingest";
import { RUN, describeDb, testCaller, testDb } from "./test-db";

const { activity, contact, experience, organization, profileSnapshot } = schema;
const db = testDb;
const n = (name: string) => `${RUN} ${name}`;
const url = `https://www.linkedin.com/in/${RUN}`;

const found = (experienceItems: unknown[]) => ({
	status: 200,
	body: {
		output: {
			found: true,
			data: {
				publicIdentifier: RUN,
				experience: experienceItems,
				education: [
					{
						school: n("Example University"),
						degree: "BA",
						fieldOfStudy: "",
						startDate: "2016",
						endDate: "2020",
					},
				],
			},
		},
		costUsd: 0.0029,
	},
});

const acme = {
	companyName: n("Acme"),
	position: "Engineer",
	startDate: "Sep 2021",
	endDate: "Present",
};

describeDb("LinkedIn ingest", () => {
	let id: string;
	let acmeId: string;

	beforeEach(async () => {
		vi.stubEnv("OPENAI_API_KEY", "");
		vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
		const [person] = await db()
			.insert(contact)
			.values({ name: n("Ada"), linkedinUrl: url })
			.returning({ id: contact.id });
		id = person.id;
		const [org] = await db()
			.insert(organization)
			.values({ name: n("Acme Inc") })
			.returning({ id: organization.id });
		acmeId = org.id;
		await db()
			.insert(experience)
			.values({ contactId: id, kind: "work", name: "typed by hand" });
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		const orgs = await db()
			.select({ id: organization.id })
			.from(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`);
		await db()
			.delete(activity)
			.where(inArray(activity.entityId, [id, ...orgs.map((o) => o.id)]));
		await db().delete(contact).where(eq(contact.id, id));
		await db()
			.delete(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`);
	});

	const pull = (raw: unknown, at = new Date()) =>
		recordPull(db(), {
			contactId: id,
			url,
			fetchedAt: at,
			raw: raw as { status: number; body: unknown },
		});

	const entries = () =>
		db()
			.select({
				name: experience.name,
				title: experience.title,
				cycle: experience.cycle,
				listed: experience.listed,
			})
			.from(experience)
			.where(eq(experience.contactId, id))
			.orderBy(experience.name);

	const pointer = async () => {
		const [row] = await db()
			.select({ company: contact.company, university: contact.university })
			.from(contact)
			.where(eq(contact.id, id));
		return row;
	};

	const profileLines = () =>
		db()
			.select({ newValue: activity.newValue })
			.from(activity)
			.where(
				and(eq(activity.entityId, id), eq(activity.verb, PROFILE_UPDATED)),
			);

	it("records an unchanged re-pull as checked, not as a second snapshot", async () => {
		expect(await pull(found([acme]), new Date("2026-01-01"))).toEqual({
			outcome: "found",
			changed: true,
		});
		expect(await pull(found([acme]), new Date("2026-02-01"))).toEqual({
			outcome: "found",
			changed: false,
		});
		const rows = await db()
			.select({
				checkedAt: profileSnapshot.checkedAt,
				costUsd: profileSnapshot.costUsd,
			})
			.from(profileSnapshot)
			.where(eq(profileSnapshot.contactId, id));
		expect(rows).toEqual([
			{ checkedAt: new Date("2026-02-01"), costUsd: 0.0058 },
		]);
		const [person] = await db()
			.select({ outcome: contact.linkedinOutcome })
			.from(contact)
			.where(eq(contact.id, id));
		expect(person.outcome).toBe("found");
	});

	it("replaces typed entries with LinkedIn's, and a replay changes nothing", async () => {
		await pull(
			found([acme, { companyName: n("Brand New"), position: "Intern" }]),
		);

		const first = await ingestProfile(db(), id);
		expect(first).toEqual({
			changed: true,
			written: 3,
			created: 2,
			matched: 1,
			photo: false,
		});
		const rows = await db()
			.select({
				kind: experience.kind,
				organizationId: experience.organizationId,
				name: experience.name,
				title: experience.title,
				startOn: experience.startOn,
				endOn: experience.endOn,
			})
			.from(experience)
			.where(eq(experience.contactId, id))
			.orderBy(experience.kind, experience.name);
		expect(rows.map(({ organizationId, ...r }) => r)).toEqual([
			{
				kind: "education",
				name: n("Example University"),
				title: "BA",
				startOn: "2016",
				endOn: "2020",
			},
			{
				kind: "work",
				name: n("Acme"),
				title: "Engineer",
				startOn: "2021-09",
				endOn: null,
			},
			{
				kind: "work",
				name: n("Brand New"),
				title: "Intern",
				startOn: null,
				endOn: null,
			},
		]);
		expect(rows[1].organizationId).toBe(acmeId);
		expect(rows.every((r) => r.organizationId)).toBe(true);
		expect(await profileLines()).toEqual([{ newValue: "3 added, 1 removed" }]);

		expect(await ingestProfile(db(), id)).toEqual({
			changed: false,
			written: 0,
			created: 0,
			matched: 0,
			photo: false,
		});
		expect(await profileLines()).toHaveLength(1);
	});

	it("keeps what was typed when LinkedIn shows nothing or cannot find them", async () => {
		await pull({
			status: 200,
			body: { output: { found: false, data: null, reason: "not_found" } },
		});
		expect((await ingestProfile(db(), id)).changed).toBe(false);
		await pull({
			status: 200,
			body: {
				output: {
					found: true,
					data: { publicIdentifier: RUN, experience: [], education: [] },
				},
			},
		});
		expect((await ingestProfile(db(), id)).changed).toBe(false);
		const rows = await db()
			.select({ name: experience.name })
			.from(experience)
			.where(eq(experience.contactId, id));
		expect(rows).toEqual([{ name: "typed by hand" }]);
		expect(await profileLines()).toEqual([]);
	});

	it("leaves an admin's edits alone when the same snapshot is replayed", async () => {
		await pull(found([acme]));
		expect((await ingestProfile(db(), id)).changed).toBe(true);
		const [work] = await db()
			.select({ id: experience.id })
			.from(experience)
			.where(and(eq(experience.contactId, id), eq(experience.kind, "work")));
		await testCaller().experiences.update({
			id: work.id,
			entry: {
				kind: "work",
				organizationId: null,
				name: n("Acme"),
				title: "Staff Engineer",
				startOn: "2021-09",
				endOn: null,
			},
		});
		await testCaller().experiences.add({
			contactId: id,
			entry: {
				kind: "work",
				organizationId: null,
				name: n("Side Project"),
				title: "Founder",
				startOn: null,
				endOn: null,
			},
		});
		const edited = await entries();

		expect(await ingestProfile(db(), id)).toEqual({
			changed: false,
			written: 0,
			created: 0,
			matched: 0,
			photo: false,
		});
		expect(await entries()).toEqual(edited);
		expect(edited.map((e) => e.title)).toEqual([
			"Staff Engineer",
			"BA",
			"Founder",
		]);
	});

	it("leaves experience alone when no item on a found profile can be read", async () => {
		expect(
			await pull({
				status: 200,
				body: {
					output: {
						found: true,
						data: {
							publicIdentifier: RUN,
							experience: [{ startDate: "2020" }],
							education: [{ fieldOfStudy: "" }],
						},
					},
				},
			}),
		).toEqual({ outcome: "empty", changed: true });
		expect((await ingestProfile(db(), id)).changed).toBe(false);
		expect((await entries()).map((e) => e.name)).toEqual(["typed by hand"]);
	});

	it("keeps the application import's entries, below LinkedIn's", async () => {
		await db()
			.insert(experience)
			.values({
				contactId: id,
				kind: "work",
				name: n("Summer Co"),
				title: "Intern",
				startOn: "2026-06",
				endOn: "2026-08",
				program: "Fellowship",
				cycle: "Summer 2026",
			});
		await pull(found([acme]));
		await ingestProfile(db(), id);
		expect(await entries()).toEqual([
			{ name: n("Acme"), title: "Engineer", cycle: null, listed: 0 },
			{ name: n("Example University"), title: "BA", cycle: null, listed: 1 },
			{
				name: n("Summer Co"),
				title: "Intern",
				cycle: "Summer 2026",
				listed: null,
			},
		]);
		expect(await pointer()).toEqual({
			company: n("Acme"),
			university: n("Example University"),
		});
	});

	it("makes an entry added by hand after the ingest the current one", async () => {
		await pull(found([acme]));
		await ingestProfile(db(), id);
		await testCaller().experiences.add({
			contactId: id,
			entry: {
				kind: "work",
				organizationId: null,
				name: n("Next Thing"),
				title: "Founder",
				startOn: null,
				endOn: null,
			},
		});
		expect((await pointer()).company).toBe(n("Next Thing"));
	});

	it("files a same-named company with a different page as its own organization", async () => {
		await db()
			.update(organization)
			.set({ linkedinUrl: "https://www.linkedin.com/company/acme-foods" })
			.where(eq(organization.id, acmeId));
		const [paged] = await db()
			.insert(organization)
			.values({
				name: n("Widget Holdings"),
				linkedinUrl: "https://www.linkedin.com/company/widget",
			})
			.returning({ id: organization.id });
		await pull(
			found([
				{
					...acme,
					companyLinkedinUrl: "https://www.linkedin.com/company/acme-robotics/",
				},
				{
					companyName: n("Widget Co"),
					position: "Intern",
					companyLinkedinUrl: "https://linkedin.com/company/widget",
				},
			]),
		);
		await ingestProfile(db(), id);
		const rows = await db()
			.select({
				name: experience.name,
				organizationId: experience.organizationId,
				page: organization.linkedinUrl,
			})
			.from(experience)
			.innerJoin(organization, eq(organization.id, experience.organizationId))
			.where(and(eq(experience.contactId, id), eq(experience.kind, "work")))
			.orderBy(experience.listed);
		expect(rows.map(({ organizationId, ...r }) => r)).toEqual([
			{
				name: n("Acme"),
				page: "https://www.linkedin.com/company/acme-robotics",
			},
			{ name: n("Widget Co"), page: "https://www.linkedin.com/company/widget" },
		]);
		expect(rows[0].organizationId).not.toBe(acmeId);
		expect(rows[1].organizationId).toBe(paged.id);
	});
});
