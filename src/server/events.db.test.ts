import * as schema from "@/db/schema";
import { guestRows } from "@/lib/guest-sheet";
import { eq, inArray, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { mergeContacts } from "./duplicates";
import { RUN, describeDb, testDb } from "./test-db";
import { createCallerFactory } from "./trpc/init";
import { appRouter } from "./trpc/root";

const { contact, event, eventGuest, experience, application } = schema;
const db = testDb;
const QUESTION = "Top 3 Professional Accomplishments (Bulleted List)";

const events = () =>
	createCallerFactory(appRouter)({
		headers: new Headers(),
		db: db(),
		role: "member",
		user: {
			id: `nobody-${RUN}`,
			email: `${RUN}@example.test`,
			name: "Database test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	}).events;

describeDb("events", () => {
	let eventId = "";
	let ids: Record<"ada" | "bo" | "cy" | "di", string>;

	beforeAll(async () => {
		const people = await db()
			.insert(contact)
			.values(
				(["Ada Lovelace", "Bo", "Cy Young", "Di Prince"] as const).map(
					(name) => ({
						name,
						email: `${name.split(" ")[0].toLowerCase()}@${RUN}.test`,
						segment: "student" as const,
						tags: [RUN],
					}),
				),
			)
			.returning({ id: contact.id, name: contact.name });
		const by = (n: string) =>
			people.find((p) => p.name?.startsWith(n))?.id ?? "";
		ids = { ada: by("Ada"), bo: by("Bo"), cy: by("Cy"), di: by("Di") };
		await db()
			.insert(experience)
			.values([
				{
					contactId: ids.ada,
					kind: "work",
					name: `Engines ${RUN}`,
					title: "Founder",
					listed: 0,
				},
				{
					contactId: ids.ada,
					kind: "education",
					name: `Cambridge ${RUN}`,
					listed: 0,
				},
			]);
		await db()
			.insert(application)
			.values({
				contactId: ids.ada,
				program: `Program ${RUN}`,
				cycle: "Summer 2026",
				answers: [{ question: QUESTION, answer: "- Built it" }],
			});
		const [row] = await db()
			.insert(event)
			.values({ name: `Dinner ${RUN}` })
			.returning();
		eventId = row.id;
	});

	afterAll(async () => {
		await db()
			.delete(event)
			.where(eq(event.name, `Dinner ${RUN}`));
		await db().delete(contact).where(sql`${RUN} = any(${contact.tags})`);
	});

	it("adds a filtered set less the unticked, then skips who is already on", async () => {
		expect(
			await events().addGuests({
				eventId,
				target: {
					filter: { segment: "student", tags: [RUN] },
					except: [ids.di],
				},
			}),
		).toEqual({ added: 3, already: 0 });
		expect(
			await events().addGuests({
				eventId,
				target: { ids: [ids.ada, ids.di] },
			}),
		).toEqual({ added: 1, already: 1 });
	});

	it("reads the guests in their order as the sheet's rows", async () => {
		await events().reorderGuests({
			eventId,
			contactIds: [ids.di, ids.ada, ids.bo, ids.cy],
		});
		const { guests } = await events().byId({ id: eventId });
		expect(guests.map((g) => g.id)).toEqual([ids.di, ids.ada, ids.bo, ids.cy]);
		expect(guestRows(guests)[1]).toEqual([
			"Ada",
			"Lovelace",
			"",
			`ada@${RUN}.test`,
			`Cambridge ${RUN}`,
			`Engines ${RUN}`,
			"Founder",
			"",
			"- Built it",
		]);
		const listed = (await events().list()).find((e) => e.id === eventId);
		expect(listed).toMatchObject({ guests: 4, spreadsheetUrl: null });
	});

	it("refuses a reorder that leaves somebody out", async () => {
		await expect(
			events().reorderGuests({ eventId, contactIds: [ids.ada, ids.bo] }),
		).rejects.toThrow("Send every guest");
	});

	it("removes, follows a merge, and drops a deleted person's row", async () => {
		expect(
			await events().removeGuests({ eventId, contactIds: [ids.cy] }),
		).toEqual({ removed: 1 });
		await mergeContacts(db(), ids.cy, [ids.bo]);
		await db().delete(contact).where(eq(contact.id, ids.di));
		const rows = await db()
			.select({ contactId: eventGuest.contactId })
			.from(eventGuest)
			.where(eq(eventGuest.eventId, eventId))
			.orderBy(eventGuest.position);
		expect(rows.map((r) => r.contactId)).toEqual([ids.ada, ids.cy]);
	});

	it("asks for a Sheets connection before publishing", async () => {
		await expect(events().publish({ id: eventId })).rejects.toThrow(
			"Connect Google Sheets",
		);
	});

	it("takes its guest rows with it when deleted", async () => {
		const [other] = await db()
			.insert(event)
			.values({ name: `Dinner ${RUN}` })
			.returning();
		await events().addGuests({ eventId: other.id, target: { ids: [ids.ada] } });
		await events().remove({ id: other.id });
		const left = await db()
			.select()
			.from(eventGuest)
			.where(inArray(eventGuest.eventId, [other.id]));
		expect(left).toEqual([]);
	});
});
