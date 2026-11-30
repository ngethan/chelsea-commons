import type { Db } from "@/db";
import * as schema from "@/db/schema";
import { EMPTY_FILTER, type RecipientFilter } from "@/lib/campaign";
import type { Outgoing } from "@/server/resend";
import { inArray, sql } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { previewRecipients, queueRecipients, sendNextBatch } from "./campaigns";
import { applyResendEvent } from "./resend-webhook";
import { RUN, describeDb, testDb } from "./test-db";
import { createCallerFactory } from "./trpc/init";
import { appRouter } from "./trpc/root";
import { optOut } from "./unsubscribe";

const { contact, campaign, campaignBatch, campaignRecipient, application } =
	schema;
const db = testDb;
const domain = `${RUN}.test`;
const HOUSE = `House ${RUN}`;
const HACKER = `Hacker, NYC ${RUN}`;
const students: RecipientFilter = {
	...EMPTY_FILTER,
	segments: ["student"],
	tags: [RUN],
};

type Reply = { status: number; body: unknown };

function fakeResend(refused: string[] = []) {
	const delivered: string[] = [];
	const done = new Map<string, { payload: string; ids: string[] }>();
	const inFlight = new Set<string>();
	const keys: string[] = [];
	const misuse: string[] = [];
	const firstPayload = new Map<string, string>();
	let script: Array<Reply | "lost"> = [];
	const json = (status: number, body: unknown) =>
		new Response(JSON.stringify(body), {
			status,
			headers: { "content-type": "application/json" },
		});

	async function resend(init: RequestInit) {
		const key = new Headers(init.headers).get("idempotency-key") ?? "";
		const payload = String(init.body);
		const batch = JSON.parse(payload) as Outgoing[];
		keys.push(key);
		const first = firstPayload.get(key);
		if (first === undefined) firstPayload.set(key, payload);
		else if (first !== payload) misuse.push(key);

		await new Promise((r) => setTimeout(r, Math.random() * 20));
		const next = script.shift();
		if (next && next !== "lost") return json(next.status, next.body);

		const before = done.get(key);
		if (before) {
			return before.payload === payload
				? json(200, { data: before.ids.map((id) => ({ id })) })
				: json(409, { name: "invalid_idempotent_request", message: "used" });
		}
		if (inFlight.has(key))
			return json(409, {
				name: "concurrent_idempotent_requests",
				message: "busy",
			});
		const bad = batch.find((m) => refused.includes(m.to[0]));
		if (bad)
			return json(422, {
				name: "validation_error",
				message: `Invalid \`to\` field: ${bad.to[0]}`,
			});

		inFlight.add(key);
		await new Promise((r) => setTimeout(r, Math.random() * 20));
		const ids = batch.map(() => crypto.randomUUID());
		done.set(key, { payload, ids });
		inFlight.delete(key);
		for (const m of batch) delivered.push(m.to[0]);
		if (next === "lost") throw new TypeError("fetch failed");
		return json(200, { data: ids.map((id) => ({ id })) });
	}

	const realFetch = globalThis.fetch;
	vi.stubEnv("RESEND_API_KEY", "re_test_not_a_key");
	vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) =>
		String(input).startsWith("https://api.resend.com/")
			? resend(init ?? {})
			: realFetch(input, init),
	);

	return {
		delivered,
		keys,
		misuse,
		idsFor: (key: string) => done.get(key)?.ids ?? [],
		script: (...replies: Array<Reply | "lost">) => {
			script = replies;
		},
	};
}

let made: string[] = [];

async function drain(id: string) {
	for (let i = 0; i < 500; i++) {
		const p = await sendNextBatch(db(), id);
		if (p.done || p.stop) return p;
	}
	throw new Error("did not finish");
}

async function newCampaign(filter: RecipientFilter = students) {
	const [row] = await db()
		.insert(campaign)
		.values({ name: RUN, subject: "Hi {{first_name}}", body: "Body", filter })
		.returning();
	made.push(row.id);
	return row.id;
}

async function started(filter: RecipientFilter = students) {
	const id = await newCampaign(filter);
	await queueRecipients(db(), id, filter);
	return id;
}

const statuses = async (id: string) =>
	(
		await db().execute<{ status: string; n: number }>(sql`
			select status, count(*)::int as n from ${campaignRecipient}
			where campaign_id = ${id} group by status order by status
		`)
	).rows;

const ageLeases = (id: string) =>
	db().execute(sql`
		update ${campaignBatch} set attempted_at = now() - interval '2 minutes'
		where campaign_id = ${id} and attempted_at is not null
	`);

function beforeWrites(builder: object, first: () => Promise<unknown>): object {
	return new Proxy(builder, {
		get(target, key) {
			const value = Reflect.get(target, key, target);
			if (key === "then")
				return (ok: never, bad: never) =>
					first().then(() => value.call(target, ok, bad));
			return typeof value === "function"
				? (...args: unknown[]) => beforeWrites(value.apply(target, args), first)
				: value;
		},
	});
}

function sendsBeforeUpdates(real: Db, send: () => Promise<unknown>): Db {
	return new Proxy(real, {
		get(target, key) {
			const value = Reflect.get(target, key, target);
			if (typeof value !== "function") return value;
			return key === "update"
				? (table: never) => beforeWrites(value.call(target, table), send)
				: value.bind(target);
		},
	});
}

const campaignsAs = (on: Db) =>
	createCallerFactory(appRouter)({
		headers: new Headers(),
		db: on,
		role: "member",
		user: {
			id: `nobody-${RUN}`,
			email: `${RUN}@example.test`,
			name: "Database test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	}).campaigns;

const byEmail = async (email: string) =>
	(await db().select().from(contact).where(sql`email = ${email}`))[0];

describeDb("campaign sending (database)", () => {
	beforeEach(async () => {
		const [ada] = await db()
			.insert(contact)
			.values([
				{
					name: "Ada Lovelace",
					email: `ada@${domain}`,
					segment: "student",
					tags: [RUN, HACKER],
				},
				{ name: "Bob", segment: "student", tags: [RUN] },
				{
					name: "Cy",
					email: `cy@${domain}`,
					segment: "student",
					tags: [RUN],
					unsubscribedAt: new Date(),
				},
				{
					name: "Dee",
					email: `dee@${domain}`,
					segment: "student",
					tags: [RUN],
					deletedAt: new Date(),
				},
				{
					name: "Eve",
					email: `eve@${domain}`,
					segment: "network",
					tags: [RUN],
				},
				{ name: "Fay", email: "fay@nowhere", segment: "student", tags: [RUN] },
				...Array.from({ length: 250 }, (_, i) => ({
					name: i % 10 === 0 ? null : `Student ${i}`,
					email: `s${i}@${domain}`,
					segment: "student" as const,
					tags: [RUN],
				})),
			])
			.returning();
		await db().insert(application).values({
			contactId: ada.id,
			program: HOUSE,
			cycle: "Summer 2027",
			stage: "accepted",
		});
	});

	afterEach(async () => {
		vi.unstubAllGlobals();
		vi.unstubAllEnvs();
		if (made.length)
			await db().delete(campaign).where(inArray(campaign.id, made));
		made = [];
		await db().delete(contact).where(sql`${RUN} = any(${contact.tags})`);
	});

	afterAll(async () => {
		await db().delete(contact).where(sql`${RUN} = any(${contact.tags})`);
	});

	it("resolves live contacts with an address who have not unsubscribed", async () => {
		const preview = await previewRecipients(db(), students);
		expect(preview.eligible).toBe(251);
		expect(preview.excluded.map((r) => [r.name, r.reason]).sort()).toEqual([
			["Bob", "no_address"],
			["Cy", "unsubscribed"],
			["Fay", "invalid_address"],
		]);
	});

	it("resolves an empty filter to nobody, and queues nobody by it", async () => {
		const preview = await previewRecipients(db(), EMPTY_FILTER);
		expect([preview.eligible, preview.excluded.length]).toEqual([0, 0]);
		const id = await newCampaign(EMPTY_FILTER);
		expect(await queueRecipients(db(), id, EMPTY_FILTER)).toBe(0);
		const [row] = await db().select().from(campaign).where(sql`id = ${id}`);
		expect(row.status).toBe("draft");
	});

	it("filters by tag and by application", async () => {
		const only = (f: Partial<RecipientFilter>) =>
			previewRecipients(db(), { ...EMPTY_FILTER, ...f });
		expect((await only({ tags: [HACKER.toLowerCase()] })).eligible).toBe(1);
		const byApp = await only({
			programs: [HOUSE],
			cycles: ["Summer 2027"],
			stages: ["accepted"],
		});
		expect(byApp.eligible).toBe(1);
		expect(
			(await only({ programs: [HOUSE], stages: ["declined"] })).eligible,
		).toBe(0);
	});

	it("queues once, however many times it is asked", async () => {
		const id = await newCampaign();
		const counts = await Promise.all([
			queueRecipients(db(), id, students),
			queueRecipients(db(), id, students),
			queueRecipients(db(), id, students),
		]);
		expect(counts.sort()).toEqual([0, 0, 251]);
		expect(await queueRecipients(db(), id, students)).toBe(0);
		expect(await statuses(id)).toEqual([{ status: "queued", n: 251 }]);
	});

	it("queues only by the filter the draft is saved with", async () => {
		const id = await newCampaign(students);
		const other = { ...students, segments: ["network" as const] };
		expect(await queueRecipients(db(), id, other)).toBe(0);
		expect(await queueRecipients(db(), id, students)).toBe(251);
	});

	it("refuses a save that lands after Send took the campaign out of draft", async () => {
		const id = await newCampaign();
		const raced = sendsBeforeUpdates(db(), () =>
			queueRecipients(db(), id, students),
		);
		await expect(
			campaignsAs(raced).update({ id, subject: "Something else" }),
		).rejects.toMatchObject({ code: "CONFLICT" });
		const [row] = await db().select().from(campaign).where(sql`id = ${id}`);
		expect([row.status, row.subject]).toEqual(["sending", "Hi {{first_name}}"]);

		const renamed = await campaignsAs(db()).update({ id, name: "Renamed" });
		expect(renamed.name).toBe("Renamed");
	});

	it("mails nobody twice with four senders racing", async () => {
		const id = await started();
		const resend = fakeResend();
		await Promise.all([1, 2, 3, 4].map(() => drain(id)));

		expect(resend.delivered).toHaveLength(251);
		expect(new Set(resend.delivered).size).toBe(251);
		expect(resend.misuse).toEqual([]);
		expect(await statuses(id)).toEqual([{ status: "sent", n: 251 }]);
		const [row] = await db().select().from(campaign).where(sql`id = ${id}`);
		expect(row.status).toBe("sent");
	});

	it("retries a lost answer once, under its key, with the payload it stored", async () => {
		const id = await started();
		const resend = fakeResend();
		resend.script("lost");

		const first = await sendNextBatch(db(), id);
		expect(first.stop).toBe(
			"Resend did not answer. Resume to try again; nobody gets it twice.",
		);
		expect(first.counts.sending).toBe(100);
		const lostKey = resend.keys[0];

		await sendNextBatch(db(), id);
		expect(resend.keys[1]).not.toBe(lostKey);

		const [held] = await db()
			.select({ contactId: campaignRecipient.contactId })
			.from(campaignRecipient)
			.where(
				sql`campaign_id = ${id} and status = 'sending' and batch_id is not null`,
			)
			.limit(1);
		await db()
			.update(contact)
			.set({ name: "Renamed Person" })
			.where(sql`id = ${held.contactId}`);

		await ageLeases(id);
		await Promise.all([1, 2, 3, 4].map(() => sendNextBatch(db(), id)));
		expect(resend.keys.filter((k) => k === lostKey)).toHaveLength(2);

		const p = await drain(id);
		expect(p.done).toBe(true);
		expect(resend.misuse).toEqual([]);
		expect(resend.delivered).toHaveLength(251);
		expect(new Set(resend.delivered).size).toBe(251);
		expect(await statuses(id)).toEqual([{ status: "sent", n: 251 }]);
		const [{ n }] = (
			await db().execute<{ n: number }>(sql`
				select count(*)::int as n from ${campaignRecipient}
				where campaign_id = ${id} and resend_id like 'campaign-batch/%'
			`)
		).rows;
		expect(n).toBe(0);
	});

	it("puts a rate-limited batch back and stops", async () => {
		const id = await started();
		const resend = fakeResend();
		resend.script({ status: 429, body: { name: "rate_limit_exceeded" } });

		const p = await sendNextBatch(db(), id);
		expect(p.stop).toBe(
			"Resend is limiting how fast this can send. The rest stay queued; resume in a minute.",
		);
		expect(p.counts.queued).toBe(251);
		expect(resend.delivered).toHaveLength(0);

		expect((await drain(id)).done).toBe(true);
		expect(resend.delivered).toHaveLength(251);
	});

	it("stops on a refusal every email shares, with everybody still queued", async () => {
		const id = await started();
		const resend = fakeResend();
		const shared = {
			status: 422,
			body: { name: "validation_error", message: "Invalid `from` field." },
		};
		resend.script(shared);

		const p = await sendNextBatch(db(), id);
		expect(p.stop).toBe("Resend refused it: Invalid `from` field.");
		expect(await statuses(id)).toEqual([{ status: "queued", n: 251 }]);

		resend.script(
			{
				status: 422,
				body: { name: "validation_error", message: "Invalid `to` field." },
			},
			shared,
		);
		await sendNextBatch(db(), id);
		const stopped = await sendNextBatch(db(), id);
		expect(stopped.stop).toBe("Resend refused it: Invalid `from` field.");
		expect(await statuses(id)).toEqual([
			{ status: "queued", n: 201 },
			{ status: "sending", n: 50 },
		]);
		expect(resend.delivered).toHaveLength(0);

		expect((await drain(id)).done).toBe(true);
		expect(resend.delivered).toHaveLength(251);
		expect(new Set(resend.delivered).size).toBe(251);
	});

	it("isolates one refused address and delivers everybody else once", async () => {
		const id = await started();
		const resend = fakeResend([`s37@${domain}`]);

		const p = await drain(id);
		expect(p.done).toBe(true);
		expect(resend.delivered).toHaveLength(250);
		expect(new Set(resend.delivered).size).toBe(250);
		expect(resend.delivered).not.toContain(`s37@${domain}`);
		expect(resend.misuse).toEqual([]);
		expect(resend.keys.length).toBeLessThanOrEqual(3 + 2 * 7);

		const failed = await db().execute<{ email: string; error: string }>(sql`
			select email, error from ${campaignRecipient}
			where campaign_id = ${id} and status = 'failed'
		`);
		expect(failed.rows).toEqual([
			{ email: `s37@${domain}`, error: `Invalid \`to\` field: s37@${domain}` },
		]);
		expect(await statuses(id)).toEqual([
			{ status: "failed", n: 1 },
			{ status: "sent", n: 250 },
		]);
	});

	it("splits safely with four senders racing", async () => {
		const id = await started();
		const resend = fakeResend([`s3@${domain}`, `s180@${domain}`]);
		await Promise.all([1, 2, 3, 4].map(() => drain(id)));
		expect(resend.delivered).toHaveLength(249);
		expect(new Set(resend.delivered).size).toBe(249);
		expect(resend.misuse).toEqual([]);
		expect(await statuses(id)).toEqual([
			{ status: "failed", n: 2 },
			{ status: "sent", n: 249 },
		]);
	});

	it("skips whoever unsubscribes mid-send, and sends the rest", async () => {
		const id = await started();
		const resend = fakeResend();
		await sendNextBatch(db(), id);
		const [{ email: later }] = await db()
			.select({ email: campaignRecipient.email })
			.from(campaignRecipient)
			.where(sql`campaign_id = ${id} and status = 'queued'`)
			.limit(1);
		await optOut(db(), (await byEmail(later)).id);

		await drain(id);
		expect(resend.delivered).not.toContain(later);
		expect(await statuses(id)).toEqual([
			{ status: "sent", n: 250 },
			{ status: "skipped", n: 1 },
		]);
	});

	it("opts out the live row when a link from before a merge is used", async () => {
		const id = await started({ ...EMPTY_FILTER, tags: [HACKER] });
		fakeResend();
		await drain(id);
		const old = await byEmail(`ada@${domain}`);

		await db()
			.update(contact)
			.set({ deletedAt: new Date() })
			.where(sql`id = ${old.id}`);
		const [kept] = await db()
			.insert(contact)
			.values({
				name: "Ada King",
				email: `ada.king@${domain}`,
				alternateEmails: [`ADA@${domain}`],
				segment: "student",
				tags: [RUN],
			})
			.returning();

		await optOut(db(), old.id);
		const [after] = await db()
			.select()
			.from(contact)
			.where(sql`id = ${kept.id}`);
		expect(after.unsubscribedAt).toBeInstanceOf(Date);
		const preview = await previewRecipients(db(), students);
		expect(preview.excluded.map((r) => [r.name, r.reason])).toContainEqual([
			"Ada King",
			"unsubscribed",
		]);
	});

	it("refuses a bounce that beats its batch's answer, then takes it", async () => {
		const id = await started({ ...EMPTY_FILTER, tags: [HACKER] });
		const resend = fakeResend();
		resend.script("lost");
		await sendNextBatch(db(), id);
		const [emailId] = resend.idsFor(resend.keys[0]);
		const bounced = {
			type: "email.bounced",
			data: { email_id: emailId, bounce: { message: "No such mailbox" } },
		};

		expect(await applyResendEvent(db(), bounced)).toBe(false);
		await ageLeases(id);
		await drain(id);
		expect(await applyResendEvent(db(), bounced)).toBe(true);
		const [row] = await db()
			.select()
			.from(campaignRecipient)
			.where(sql`campaign_id = ${id}`);
		expect([row.status, row.error]).toEqual(["bounced", "No such mailbox"]);
		expect(
			await applyResendEvent(db(), {
				type: "email.delivered",
				data: { email_id: "not-ours" },
			}),
		).toBe(true);
	});

	it("marks spam reports by Resend's id, and a report unsubscribes", async () => {
		const id = await started({ ...EMPTY_FILTER, tags: [HACKER] });
		fakeResend();
		await drain(id);
		const [row] = await db()
			.select()
			.from(campaignRecipient)
			.where(sql`campaign_id = ${id}`);

		const report = {
			type: "email.complained",
			data: { email_id: row.resendId ?? "" },
		};
		expect(await applyResendEvent(db(), report)).toBe(true);
		expect(await applyResendEvent(db(), report)).toBe(true);
		const [person] = await db()
			.select()
			.from(contact)
			.where(sql`id = ${row.contactId}`);
		expect(person.unsubscribedAt).toBeInstanceOf(Date);
		const [last] = await db()
			.select()
			.from(campaignRecipient)
			.where(sql`campaign_id = ${id}`);
		expect(last.status).toBe("complained");
	});

	it("keeps a permanent bounce at the same address out of the next campaign", async () => {
		const first = await started({ ...EMPTY_FILTER, tags: [HACKER] });
		fakeResend();
		await drain(first);
		const [row] = await db()
			.select()
			.from(campaignRecipient)
			.where(sql`campaign_id = ${first}`);

		await applyResendEvent(db(), {
			type: "email.bounced",
			data: { email_id: row.resendId ?? "", bounce: { type: "Temporary" } },
		});
		expect((await previewRecipients(db(), students)).eligible).toBe(251);

		await applyResendEvent(db(), {
			type: "email.bounced",
			data: { email_id: row.resendId ?? "", bounce: { type: "Permanent" } },
		});
		const after = await previewRecipients(db(), students);
		expect(after.eligible).toBe(250);
		expect(after.excluded.map((r) => [r.name, r.reason])).toContainEqual([
			"Ada Lovelace",
			"bounced",
		]);
		const second = await started();
		const queued = await db().execute<{ email: string }>(sql`
			select email from ${campaignRecipient} where campaign_id = ${second}
		`);
		expect(queued.rows.map((r) => r.email)).not.toContain(`ada@${domain}`);

		await db()
			.update(contact)
			.set({ email: `ada@new.${domain}` })
			.where(sql`id = ${row.contactId}`);
		expect((await previewRecipients(db(), students)).eligible).toBe(251);
	});

	it("fails, rather than resends, a batch whose key Resend may have forgotten", async () => {
		const id = await started();
		const resend = fakeResend();
		resend.script("lost");
		await sendNextBatch(db(), id);
		await db().execute(sql`
			update ${campaignBatch}
			set created_at = now() - interval '23 hours 1 minute',
				attempted_at = now() - interval '2 minutes'
			where campaign_id = ${id}
		`);
		await drain(id);
		expect(resend.delivered).toHaveLength(251);
		expect(new Set(resend.delivered).size).toBe(251);
		expect(await statuses(id)).toEqual([
			{ status: "failed", n: 100 },
			{ status: "sent", n: 151 },
		]);
	});
});
