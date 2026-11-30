import { db } from "@/db";
import { activity, contact, organization, user } from "@/db/schema";
import type { Role } from "@/lib/roles";
import { validateProposal } from "@/server/ai/proposal";
import { READ_TOOLS } from "@/server/ai/read-tools";
import { describeDb } from "@/server/test-db";
import { createCallerFactory } from "@/server/trpc/init";
import { appRouter, createCoreCaller } from "@/server/trpc/root";
import { eq, like, or } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";

const T = `aisafety${Date.now().toString(36)}`;
const at = (who: string) => `${who}.${T}@example.test`;
const actorId = `user-${T}`;
let zeb = "";

const WRITES = new Set(["insert", "update", "delete", "execute", "batch"]);

function readOnly() {
	const real = db();
	return new Proxy(real, {
		get(target, key, receiver) {
			if (WRITES.has(String(key)))
				throw new Error(`a read tool tried db.${String(key)}`);
			const value = Reflect.get(target, key, receiver);
			return typeof value === "function" ? value.bind(target) : value;
		},
	});
}

function context(role: Role, database = db()) {
	return {
		headers: new Headers(),
		db: database,
		role,
		user: {
			id: actorId,
			email: at("actor"),
			name: "AI safety test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	};
}

describeDb("the assistant against a database", () => {
	beforeAll(async () => {
		Reflect.deleteProperty(process.env, "OPENAI_API_KEY");
		await db()
			.insert(user)
			.values({ id: actorId, name: "AI safety test", email: at("actor") });
		const [row] = await db()
			.insert(contact)
			.values({
				name: `Zebulon Quarterfield ${T}`,
				email: at("zeb"),
				alternateEmails: [at("zeb-old")],
				tags: [T],
			})
			.returning({ id: contact.id });
		zeb = row.id;
	});

	afterAll(async () => {
		await db().delete(activity).where(eq(activity.actorUserId, actorId));
		await db()
			.delete(contact)
			.where(or(eq(contact.id, zeb), eq(contact.email, at("new"))));
		await db().delete(user).where(eq(user.id, actorId));
		await db()
			.delete(organization)
			.where(like(organization.name, `%${T}%`));
	});

	it("runs every read tool as a viewer without writing", async () => {
		const ctx = context("viewer", readOnly());
		const tc = { ctx, caller: createCoreCaller(ctx) };
		const inputs: Record<string, unknown> = {
			get_contact: { email: at("zeb-old").toUpperCase() },
			get_organization: { name: "nobody by this name" },
			get_post: { id: "00000000-0000-4000-8000-000000000000" },
			list_contacts: { tag: T },
			search_records: { query: T },
			parse_contact_list: { text: `Zeb <${at("zeb-old")}>\n${at("new")}` },
		};
		const answers = Object.fromEntries(
			await Promise.all(
				READ_TOOLS.map(
					async (tool) =>
						[tool.name, await tool.run(inputs[tool.name] ?? {}, tc)] as const,
				),
			),
		);

		for (const [name, answer] of Object.entries(answers))
			if (name !== "get_post") expect(answer.ok, name).toBe(true);
		expect(answers.get_post).toMatchObject({ ok: false, summary: "failed" });

		expect(JSON.parse(answers.get_contact.content)).toMatchObject({
			id: zeb,
			alternateEmails: [at("zeb-old")],
		});
		expect(JSON.parse(answers.list_contacts.content)).toMatchObject({
			total: 1,
			contacts: [{ id: zeb, segment: "network" }],
		});
		expect(JSON.parse(answers.parse_contact_list.content)).toMatchObject({
			new: 1,
			alreadyOnList: 1,
			rows: [
				{ email: at("zeb-old"), existingContactId: zeb },
				{ email: at("new"), existingContactId: null },
			],
		});
	});

	it("pastes what parse_contact_list said it would", async () => {
		const out = await createCoreCaller(context("member")).contacts.importPaste({
			text: `Zeb <${at("zeb-old")}>\n${at("new")}`,
		});
		expect(out).toEqual({ created: 1, skipped: [at("zeb-old")], invalid: [] });
	});

	it("agrees with the Add sheet about who may already be on the list", async () => {
		const ctx = context("member");
		const caller = createCoreCaller(ctx);
		const name = `Zebulon Quarterfeld ${T}`;
		const [twin] = await caller.contacts.twins({ name });
		expect(twin?.id).toBe(zeb);

		const out = await validateProposal(
			"toolu_twin",
			{ summary: "Add Zeb", operations: [{ op: "create_contact", name }] },
			{ ctx, caller },
		);
		expect(out.ok).toBe(true);
		if (out.ok)
			expect(out.proposal.operations[0].warnings).toEqual([
				`Zebulon Quarterfield ${T} (${at("zeb")}) may be the same person; this adds a second`,
			]);

		const refused = await validateProposal(
			"toolu_dupe",
			{
				summary: "Add Zeb",
				operations: [{ op: "create_contact", email: at("zeb-old") }],
			},
			{ ctx, caller },
		);
		expect(refused.ok).toBe(false);
	});

	it("applies through the ordinary procedures, as the person who pressed Apply", async () => {
		const caller = createCallerFactory(appRouter)(context("member"));
		const out = await caller.ai.applyProposal({
			operations: [
				{ op: "update_contact", id: zeb, status: "committed" },
				{
					op: "add_experience",
					contactId: zeb,
					kind: "work",
					organization: { name: `Testworks ${T}` },
					title: " Test Engineer ",
					startOn: "2026-09",
				},
			],
		});
		expect(out).toMatchObject({ applied: 2, failed: 0 });

		const [row] = await db().select().from(contact).where(eq(contact.id, zeb));
		expect(row).toMatchObject({
			status: "committed",
			title: "Test Engineer",
			company: `Testworks ${T}`,
			segment: "network",
		});
		const logged = await db()
			.select({ actor: activity.actorUserId, field: activity.field })
			.from(activity)
			.where(eq(activity.entityId, zeb));
		expect(logged).toEqual(
			expect.arrayContaining([
				{ actor: actorId, field: "status" },
				{ actor: actorId, field: "Experience" },
			]),
		);
	});
});
