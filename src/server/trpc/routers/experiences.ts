import { runWrites } from "@/db";
import { contact, experience, organization } from "@/db/schema";
import { EXPERIENCE_KINDS, experienceFields } from "@/lib/experience";
import { experienceLabel, experiencesOf } from "@/server/experience";
import { indexPeople, reindexQuietly } from "@/server/search";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { logActivity } from "../activity";
import { type Context, createTRPCRouter, protectedProcedure } from "../init";

type Entry = typeof experience.$inferSelect;

async function labelOf(db: Context["db"], e: Entry) {
	const [org] = e.organizationId
		? await db
				.select({ name: organization.name })
				.from(organization)
				.where(eq(organization.id, e.organizationId))
		: [];
	return experienceLabel({ title: e.title, organization: org?.name ?? e.name });
}

async function requireLive(db: Context["db"], contactId: string) {
	const [person] = await db
		.select({ id: contact.id })
		.from(contact)
		.where(and(eq(contact.id, contactId), isNull(contact.deletedAt)));
	if (!person)
		throw new TRPCError({ code: "NOT_FOUND", message: "No such contact." });
}

async function liveEntry(db: Context["db"], id: string) {
	const [row] = await db
		.select({ entry: experience })
		.from(experience)
		.innerJoin(
			contact,
			and(eq(contact.id, experience.contactId), isNull(contact.deletedAt)),
		)
		.where(eq(experience.id, id))
		.limit(1);
	if (!row)
		throw new TRPCError({ code: "NOT_FOUND", message: "No such entry." });
	return row.entry;
}

async function recordChange(
	ctx: Pick<Context, "db"> & { user: { id: string } },
	change: { before?: Entry; after?: Entry },
) {
	const entry = change.after ?? change.before;
	if (!entry) return;
	await logActivity({
		actorUserId: ctx.user.id,
		entityType: "contact",
		entityId: entry.contactId,
		verb: "updated",
		field: "Experience",
		oldValue: change.before ? await labelOf(ctx.db, change.before) : null,
		newValue: change.after ? await labelOf(ctx.db, change.after) : null,
	});
	await reindexQuietly(() =>
		indexPeople([entry.contactId], [change.before?.organizationId ?? null]),
	);
}

export const experiencesRouter = createTRPCRouter({
	byContact: protectedProcedure
		.input(z.object({ contactId: z.uuid() }))
		.query(({ ctx, input }) => experiencesOf(ctx.db, [input.contactId])),

	add: protectedProcedure
		.input(z.object({ contactId: z.uuid(), entry: experienceFields }))
		.mutation(async ({ ctx, input }) => {
			await requireLive(ctx.db, input.contactId);
			const [row] = await ctx.db
				.insert(experience)
				.values({
					contactId: input.contactId,
					...input.entry,
					listed: sql`(select min("listed") - 1 from "experience" where "contact_id" = ${input.contactId} and "kind" = ${input.entry.kind})`,
				})
				.returning();
			await recordChange(ctx, { after: row });
			return row;
		}),

	update: protectedProcedure
		.input(z.object({ id: z.uuid(), entry: experienceFields }))
		.mutation(async ({ ctx, input }) => {
			const before = await liveEntry(ctx.db, input.id);
			const [row] = await ctx.db
				.update(experience)
				.set({ ...input.entry, updatedAt: new Date() })
				.where(eq(experience.id, input.id))
				.returning();
			await recordChange(ctx, { before, after: row });
			return row;
		}),

	reorder: protectedProcedure
		.input(
			z.object({
				contactId: z.uuid(),
				kind: z.enum(EXPERIENCE_KINDS),
				ids: z.array(z.uuid()),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			await requireLive(ctx.db, input.contactId);
			const before = (await experiencesOf(ctx.db, [input.contactId])).filter(
				(e) => e.kind === input.kind,
			);
			const wanted = new Set(input.ids);
			if (
				wanted.size !== input.ids.length ||
				before.length !== wanted.size ||
				before.some((e) => !wanted.has(e.id))
			)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Send every one of this person's entries of that kind.",
				});
			await runWrites(
				ctx.db,
				input.ids.map((id, listed) =>
					ctx.db
						.update(experience)
						.set({ listed, updatedAt: new Date() })
						.where(eq(experience.id, id)),
				),
			);
			const label = (e: (typeof before)[number]) =>
				experienceLabel({
					title: e.title,
					organization: e.organizationName ?? e.name,
				});
			const byId = new Map(before.map((e) => [e.id, e]));
			const after = input.ids.flatMap((id) => {
				const e = byId.get(id);
				return e ? [e] : [];
			});
			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "contact",
				entityId: input.contactId,
				verb: "updated",
				field: "Experience order",
				oldValue: before.map(label).join(", "),
				newValue: after.map(label).join(", "),
			});
			await reindexQuietly(() => indexPeople([input.contactId], []));
			return experiencesOf(ctx.db, [input.contactId]);
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const before = await liveEntry(ctx.db, input.id);
			await ctx.db.delete(experience).where(eq(experience.id, input.id));
			await recordChange(ctx, { before });
			return { deleted: true };
		}),
});
