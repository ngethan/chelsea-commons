import * as schema from "@/db/schema";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RUN, describeDb, testCaller, testDb } from "./test-db";

const { contact, experience } = schema;
const db = testDb;
const n = (name: string) => `${RUN} ${name}`;

describeDb("experiences.reorder", () => {
	let id: string;
	let ids: string[];

	beforeEach(async () => {
		vi.stubEnv("OPENAI_API_KEY", "");
		const [person] = await db()
			.insert(contact)
			.values({ name: n("Ada") })
			.returning({ id: contact.id });
		id = person.id;
		const rows = await db()
			.insert(experience)
			.values([
				{ contactId: id, kind: "work", name: n("Old"), startOn: "2019" },
				{ contactId: id, kind: "work", name: n("New"), startOn: "2024" },
				{ contactId: id, kind: "education", name: n("School") },
			])
			.returning({ id: experience.id });
		ids = rows.map((r) => r.id);
	});

	afterEach(async () => {
		vi.unstubAllEnvs();
		await db().delete(contact).where(eq(contact.id, id));
	});

	const company = async () => {
		const [row] = await db()
			.select({ company: contact.company })
			.from(contact)
			.where(eq(contact.id, id));
		return row.company;
	};

	it("puts the entries in the order sent and moves the pointer to the first", async () => {
		expect(await company()).toBe(n("New"));
		const listed = await testCaller().experiences.reorder({
			contactId: id,
			kind: "work",
			ids: [ids[0], ids[1]],
		});
		expect(listed.filter((e) => e.kind === "work").map((e) => e.name)).toEqual([
			n("Old"),
			n("New"),
		]);
		expect(await company()).toBe(n("Old"));
	});

	it("refuses a list that is not exactly the person's entries of that kind", async () => {
		const reorder = (sent: string[]) =>
			testCaller().experiences.reorder({
				contactId: id,
				kind: "work",
				ids: sent,
			});
		await expect(reorder([ids[0]])).rejects.toThrow(/every one/);
		await expect(reorder([ids[0], ids[0]])).rejects.toThrow(/every one/);
		await expect(reorder([ids[0], ids[2]])).rejects.toThrow(/every one/);
		expect(await company()).toBe(n("New"));
	});
});
