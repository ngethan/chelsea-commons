import { db } from "@/db";
import {
	activity,
	application,
	contact,
	interaction,
	invitedUser,
	link,
	post,
	tag,
	user,
} from "@/db/schema";
import type { Role } from "@/lib/roles";
import { createCoreCaller } from "@/server/trpc/root";
import { and, eq, inArray, like, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const URL = process.env.TEST_DATABASE_URL;
const T = `crmtest${Date.now().toString(36)}`;
const at = (who: string) => `${who}.${T}@example.test`;

let actorId = "";
const contactIds: string[] = [];
let postA = "";
let postB = "";

function caller(role: Role) {
	return createCoreCaller({
		headers: new Headers(),
		db: db(),
		role,
		user: {
			id: actorId,
			email: at("actor"),
			name: "CRM test",
			emailVerified: true,
			createdAt: new Date(),
			updatedAt: new Date(),
		},
	});
}

async function person(fields: Partial<typeof contact.$inferInsert>) {
	const [row] = await db().insert(contact).values(fields).returning();
	contactIds.push(row.id);
	return row;
}

describe.skipIf(!URL)("CRM against a database", () => {
	beforeAll(async () => {
		process.env.DATABASE_URL = URL;
		Reflect.deleteProperty(process.env, "OPENAI_API_KEY");
		actorId = `user-${T}`;
		await db()
			.insert(user)
			.values({ id: actorId, name: "CRM test", email: at("actor") });
		const posts = await db()
			.insert(post)
			.values([
				{ slug: `${T}-a`, name: `${T} A`, doc: { type: "doc", content: [] } },
				{ slug: `${T}-b`, name: `${T} B`, doc: { type: "doc", content: [] } },
			])
			.returning({ id: post.id });
		[postA, postB] = posts.map((p) => p.id);
	});

	afterAll(async () => {
		if (!actorId) return;
		const d = db();
		await d.delete(activity).where(inArray(activity.entityId, contactIds));
		await d.delete(activity).where(eq(activity.actorUserId, actorId));
		await d.delete(contact).where(inArray(contact.id, contactIds));
		await d.delete(post).where(like(post.slug, `${T}-%`));
		await d.delete(invitedUser).where(like(invitedUser.email, `%.${T}@%`));
		await d.delete(tag).where(like(tag.name, `${T}%`));
		await d.delete(user).where(eq(user.id, actorId));
	});

	describe("access.invite", () => {
		it("refuses an admin re-inviting an owner, and leaves the owner as they were", async () => {
			const [owner] = await db()
				.insert(invitedUser)
				.values({ email: at("owner"), role: "owner" })
				.returning();

			await expect(
				caller("admin").access.invite({ email: at("owner"), role: "viewer" }),
			).rejects.toMatchObject({ code: "CONFLICT" });

			const rows = await db()
				.select({ id: invitedUser.id, role: invitedUser.role })
				.from(invitedUser)
				.where(eq(invitedUser.email, at("owner")));
			expect(rows).toEqual([{ id: owner.id, role: "owner" }]);
		});

		it("replaces a revoked row when somebody withdrawn is invited again", async () => {
			await db()
				.insert(invitedUser)
				.values({ email: at("gone"), role: "member", revokedAt: new Date() });

			const row = await caller("admin").access.invite({
				email: ` ${at("gone").toUpperCase()} `,
				role: "viewer",
			});

			const rows = await db()
				.select({ role: invitedUser.role, revokedAt: invitedUser.revokedAt })
				.from(invitedUser)
				.where(eq(invitedUser.email, at("gone")));
			expect(row.email).toBe(at("gone"));
			expect(rows).toEqual([{ role: "viewer", revokedAt: null }]);
		});
	});

	describe("contacts", () => {
		it("takes a padded address on create and stores it plain", async () => {
			const row = await caller("member").contacts.create({
				name: `${T} Padded`,
				email: `  ${at("Padded").toUpperCase()}  `,
			});
			contactIds.push(row.id);
			expect(row.email).toBe(at("padded"));
			expect(row.status).toBe("prospect");
			expect(row.segment).toBe("network");
		});

		it("shows one logged interaction once on the timeline", async () => {
			const row = await person({ name: `${T} Logged` });
			await caller("member").interactions.create({
				contactId: row.id,
				topic: "Meeting",
				summary: "Coffee in Chelsea.",
			});
			const timeline = await caller("member").contacts.timeline({
				id: row.id,
			});
			expect(timeline.map((e) => e.kind)).toEqual(["interaction"]);
			expect(timeline[0]).toMatchObject({
				topic: "Meeting",
				summary: "Coffee in Chelsea.",
			});
		});

		it("lists the holder of the address first, then the closest names", async () => {
			const exact = await person({ name: `${T} Holmberg` });
			const close = await person({ name: `${T} Holmbergs` });
			const holder = await person({
				name: "Aaron Unrelated",
				email: "x@elsewhere.test",
				alternateEmails: [at("Twin").toUpperCase()],
			});
			const twins = await caller("member").contacts.twins({
				name: `${T} Holmberg`,
				email: at("twin"),
			});
			expect(twins.map((t) => t.id).slice(0, 3)).toEqual([
				holder.id,
				exact.id,
				close.id,
			]);

			const byName = await caller("member").contacts.twins({
				name: `${T} Holmberg`,
			});
			expect(byName.map((t) => t.id).slice(0, 2)).toEqual([exact.id, close.id]);
			const byEmail = await caller("member").contacts.twins({
				email: at("twin"),
			});
			expect(byEmail.map((t) => t.id)).toEqual([holder.id]);
		});

		it("merges a group in one go, moving what does not collide", async () => {
			const keep = await person({
				name: `${T} Keep`,
				email: at("keep"),
				tags: [`${T}a`],
			});
			const drop = await person({
				name: `${T} Keep`,
				email: at("drop"),
				tags: [`${T}A`, `${T}b`],
				segment: "student",
			});
			const other = await person({ name: `${T} Keep`, email: at("other") });

			await db()
				.insert(interaction)
				.values([
					{ contactId: drop.id, summary: "One" },
					{ contactId: other.id, summary: "Two" },
				]);
			await db()
				.insert(link)
				.values([
					{ ref: `${T}1`, contactId: keep.id, postId: postA },
					{ ref: `${T}2`, contactId: drop.id, postId: postA },
					{ ref: `${T}3`, contactId: drop.id, postId: postB },
					{ ref: `${T}4`, contactId: other.id, postId: postB },
				]);
			await db()
				.insert(application)
				.values([
					{ contactId: keep.id, program: T, cycle: "One" },
					{ contactId: drop.id, program: T, cycle: "One" },
					{ contactId: drop.id, program: T, cycle: "Two" },
				]);

			const result = await caller("member").contacts.mergeMany({
				keepId: keep.id,
				dropIds: [drop.id, other.id],
			});
			expect(result).toEqual({ keptId: keep.id, merged: 2 });

			const [kept] = await db()
				.select()
				.from(contact)
				.where(eq(contact.id, keep.id));
			expect(kept).toMatchObject({
				email: at("keep"),
				segment: "student",
				tags: [`${T}a`, `${T}b`],
				alternateEmails: [at("drop"), at("other")],
				deletedAt: null,
			});

			const retired = await db()
				.select({ id: contact.id })
				.from(contact)
				.where(
					and(
						inArray(contact.id, [drop.id, other.id]),
						sql`${contact.deletedAt} is not null`,
					),
				);
			expect(retired).toHaveLength(2);

			const owners = async (
				rows: Promise<Array<{ key: string; contactId: string }>>,
			) => Object.fromEntries((await rows).map((r) => [r.key, r.contactId]));
			expect(
				await owners(
					db()
						.select({ key: link.ref, contactId: link.contactId })
						.from(link)
						.where(like(link.ref, `${T}%`)),
				),
			).toEqual({
				[`${T}1`]: keep.id,
				[`${T}2`]: drop.id,
				[`${T}3`]: keep.id,
				[`${T}4`]: other.id,
			});
			const applications = await db()
				.select({ cycle: application.cycle, contactId: application.contactId })
				.from(application)
				.where(eq(application.program, T))
				.orderBy(application.cycle, application.contactId);
			expect(applications).toEqual(
				[
					{ cycle: "One", contactId: keep.id },
					{ cycle: "One", contactId: drop.id },
					{ cycle: "Two", contactId: keep.id },
				].sort((a, b) =>
					a.cycle === b.cycle
						? a.contactId.localeCompare(b.contactId)
						: a.cycle.localeCompare(b.cycle),
				),
			);
			const logged = await db()
				.select({ contactId: interaction.contactId })
				.from(interaction)
				.where(inArray(interaction.contactId, [keep.id, drop.id, other.id]));
			expect(logged).toEqual([{ contactId: keep.id }, { contactId: keep.id }]);
		});
	});
});
