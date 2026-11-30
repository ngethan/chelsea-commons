import * as schema from "@/db/schema";
import { buildRows } from "@/lib/application-import";
import { eq, inArray, sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { applyPlan, planImport } from "./application-import";
import { canonicalLabels, setStages } from "./applications";
import { RUN, describeDb, testDb } from "./test-db";

const { contact, application, organization } = schema;
const db = testDb;
const domain = `${RUN}.test`;
const HOUSE = `House ${RUN}`;
let ada: string;
let bob: string;

const mine = sql`${contact.email} like ${`%@${domain}`}`;

describeDb("applications (database)", () => {
	beforeEach(async () => {
		vi.stubEnv("OPENAI_API_KEY", "");
		vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
		[{ id: ada }, { id: bob }] = await db()
			.insert(contact)
			.values([
				{ name: "Ada", email: `ada@${domain}`, segment: "student" },
				{ name: null, email: `bob@${domain}`, segment: "student" },
			])
			.returning({ id: contact.id });
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		await db().delete(contact).where(mine);
		await db()
			.delete(organization)
			.where(sql`${organization.name} like ${`%${RUN}%`}`);
	});

	it("keeps the form's question order through the database", async () => {
		const { rows } = buildRows(
			[
				["Email", "Tell us about something you built", "Why NYC?", "Age"],
				[`ada@${domain}`, "A loom", "The people", "19"],
			],
			["email", "answer", "answer", "answer"],
		);
		await db().insert(application).values({
			contactId: ada,
			program: HOUSE,
			cycle: "Summer 2027",
			answers: rows[0].answers,
		});
		const [stored] = await db()
			.select({ answers: application.answers })
			.from(application)
			.where(eq(application.contactId, ada));
		expect(stored.answers.map((a) => a.question)).toEqual([
			"Tell us about something you built",
			"Why NYC?",
			"Age",
		]);
	});

	it("spells a program and cycle the way they are already spelled", async () => {
		await db()
			.insert(application)
			.values({ contactId: ada, program: HOUSE, cycle: `Summer ${RUN}` });
		await db()
			.insert(application)
			.values({
				contactId: bob,
				program: HOUSE.toLowerCase(),
				cycle: `summer ${RUN}`,
			});
		expect(
			await canonicalLabels(db(), {
				program: HOUSE.toUpperCase(),
				cycle: `SUMMER ${RUN}`,
			}),
		).toEqual({ program: HOUSE, cycle: `Summer ${RUN}` });
		expect(
			await canonicalLabels(db(), { program: `Talent ${RUN}`, cycle: "Fall" }),
		).toEqual({ program: `Talent ${RUN}`, cycle: "Fall" });
	});

	it("moves several at once and logs only the ones that moved", async () => {
		const [a, b] = await db()
			.insert(application)
			.values([
				{ contactId: ada, program: HOUSE, cycle: "Summer 2027" },
				{
					contactId: bob,
					program: HOUSE,
					cycle: "Summer 2027",
					stage: "interview",
				},
			])
			.returning({ id: application.id });

		const entries = await setStages(db(), {
			ids: [a.id, b.id],
			stage: "interview",
			actorUserId: null,
		});
		expect(entries).toEqual([
			{
				actorUserId: null,
				entityType: "contact",
				entityId: ada,
				verb: "updated",
				field: `${HOUSE} Summer 2027 stage`,
				oldValue: "Applied",
				newValue: "Interview",
			},
		]);
		const stages = await db()
			.select({ stage: application.stage })
			.from(application)
			.where(eq(application.program, HOUSE));
		expect(stages.map((s) => s.stage)).toEqual(["interview", "interview"]);

		expect(
			await setStages(db(), {
				ids: [a.id],
				stage: "interview",
				actorUserId: null,
			}),
		).toEqual([]);
	});

	it("imports what its dry run said it would, and converges when sent again", async () => {
		const loom = `Loom ${RUN}`;
		const { rows } = buildRows(
			[
				["Email", "Name", "Company", "Why?"],
				[`ADA@${domain}`, "Ada Lovelace", "", "Looms"],
				[`bob@${domain}`, "Bob Babbage", loom, "Engines"],
				[`cy@${domain}`, "Cy", loom, "Cards"],
			],
			["email", "name", "organization", "answer"],
		);
		const input = { program: HOUSE, cycle: "Summer 2027", last: false, rows };

		const planned = (await planImport(db(), input)).summary;
		expect(planned).toEqual({
			created: 1,
			matched: 2,
			byLinkedin: 0,
			conflicts: 0,
			repeats: 0,
			applications: { new: 3, updated: 0, unchanged: 0 },
			companies: { matched: [], created: [], nothing: 0, unchecked: 2 },
			universities: { matched: [], created: [], nothing: 0, unchecked: 0 },
			experiences: { added: 2, dated: 0, linked: 0 },
			phones: [],
			filled: 1,
		});
		const written = await applyPlan(db(), await planImport(db(), input), "");
		expect(written).toEqual(planned);

		const people = await db()
			.select({
				email: contact.email,
				name: contact.name,
				org: organization.name,
				company: contact.company,
				segment: contact.segment,
			})
			.from(contact)
			.leftJoin(organization, eq(organization.id, contact.organizationId))
			.where(mine)
			.orderBy(contact.email);
		expect(people).toEqual([
			{
				email: `ada@${domain}`,
				name: "Ada",
				org: null,
				company: null,
				segment: "student",
			},
			{
				email: `bob@${domain}`,
				name: "Bob Babbage",
				org: null,
				company: loom,
				segment: "student",
			},
			{
				email: `cy@${domain}`,
				name: "Cy",
				org: null,
				company: loom,
				segment: "student",
			},
		]);

		const again = await applyPlan(db(), await planImport(db(), input), "");
		expect(again).toEqual({
			created: 0,
			matched: 3,
			byLinkedin: 0,
			conflicts: 0,
			repeats: 0,
			applications: { new: 0, updated: 0, unchanged: 3 },
			companies: { matched: [], created: [], nothing: 0, unchecked: 2 },
			universities: { matched: [], created: [], nothing: 0, unchecked: 0 },
			experiences: { added: 0, dated: 0, linked: 0 },
			phones: [],
			filled: 0,
		});
		const apps = await db()
			.select({ id: application.id })
			.from(application)
			.where(inArray(application.program, [HOUSE]));
		expect(apps).toHaveLength(3);
	});
});
