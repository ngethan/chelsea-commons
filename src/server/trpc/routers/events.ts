import { type Db, runWrites } from "@/db";
import { application, contact, event, eventGuest } from "@/db/schema";
import { guestRows } from "@/lib/guest-sheet";
import { experiencesOf } from "@/server/experience";
import { accessTokenFor } from "@/server/integrations/google";
import {
	createSheet,
	sheetAvailable,
	writeSheet,
} from "@/server/integrations/sheets";
import { contactTarget, contactTargetIds } from "@/server/lists";
import { TRPCError } from "@trpc/server";
import { and, count, eq, inArray, isNull, max, sql } from "drizzle-orm";
import { z } from "zod";
import { fieldChanges, logActivity } from "../activity";
import { createTRPCRouter, protectedProcedure } from "../init";

async function load(db: Db, id: string) {
	const [row] = await db.select().from(event).where(eq(event.id, id)).limit(1);
	if (!row)
		throw new TRPCError({ code: "NOT_FOUND", message: "No such event." });
	return row;
}

async function guestsOf(db: Db, eventId: string) {
	const people = await db
		.select({
			id: contact.id,
			name: contact.name,
			email: contact.email,
			phone: contact.phone,
			phoneUnverified: contact.phoneUnverified,
			linkedinUrl: contact.linkedinUrl,
		})
		.from(eventGuest)
		.innerJoin(
			contact,
			and(eq(contact.id, eventGuest.contactId), isNull(contact.deletedAt)),
		)
		.where(eq(eventGuest.eventId, eventId))
		.orderBy(eventGuest.position, eventGuest.createdAt, contact.id);
	const ids = people.map((p) => p.id);
	const [entries, applications] = await Promise.all([
		experiencesOf(db, ids),
		ids.length === 0
			? []
			: db
					.select({
						contactId: application.contactId,
						submittedAt: application.submittedAt,
						createdAt: application.createdAt,
						answers: application.answers,
					})
					.from(application)
					.where(inArray(application.contactId, ids)),
	]);
	return people.map((person) => ({
		...person,
		experiences: entries.filter((e) => e.contactId === person.id),
		applications: applications.filter((a) => a.contactId === person.id),
	}));
}

const details = z.object({
	name: z.string().trim().min(1, "A name is required.").optional(),
	date: z.iso.date().nullable().optional(),
	notes: z
		.string()
		.trim()
		.transform((v) => v || null)
		.nullable()
		.optional(),
});

const guests = z.object({
	eventId: z.uuid(),
	contactIds: z.array(z.uuid()).min(1).max(10_000),
});

export const eventsRouter = createTRPCRouter({
	list: protectedProcedure.query(({ ctx }) =>
		ctx.db
			.select({
				id: event.id,
				name: event.name,
				date: event.date,
				spreadsheetUrl: event.spreadsheetUrl,
				guests: count(contact.id),
			})
			.from(event)
			.leftJoin(eventGuest, eq(eventGuest.eventId, event.id))
			.leftJoin(
				contact,
				and(eq(contact.id, eventGuest.contactId), isNull(contact.deletedAt)),
			)
			.groupBy(event.id)
			.orderBy(
				sql`${event.date} desc nulls last`,
				sql`${event.createdAt} desc`,
			),
	),

	byId: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => ({
			event: await load(ctx.db, input.id),
			guests: await guestsOf(ctx.db, input.id),
		})),

	create: protectedProcedure.mutation(async ({ ctx }) => {
		const [row] = await ctx.db
			.insert(event)
			.values({ name: "Untitled", createdBy: ctx.user.id })
			.returning();
		await logActivity({
			actorUserId: ctx.user.id,
			entityType: "event",
			entityId: row.id,
			verb: "created",
		});
		return row;
	}),

	update: protectedProcedure
		.input(details.extend({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const { id, ...patch } = input;
			const before = await load(ctx.db, id);
			const [row] = await ctx.db
				.update(event)
				.set({ ...patch, updatedAt: new Date() })
				.where(eq(event.id, id))
				.returning();
			await logActivity(
				fieldChanges(
					{ actorUserId: ctx.user.id, entityType: "event", entityId: id },
					before,
					patch,
					["name", "date", "notes"],
				),
			);
			return row;
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const deleted = await ctx.db
				.delete(event)
				.where(eq(event.id, input.id))
				.returning({ id: event.id, name: event.name });
			if (deleted.length === 0)
				throw new TRPCError({ code: "NOT_FOUND", message: "No such event." });
			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "event",
				entityId: input.id,
				verb: "deleted",
				oldValue: deleted[0].name,
			});
			return { id: input.id };
		}),

	addGuests: protectedProcedure
		.input(z.object({ eventId: z.uuid(), target: contactTarget }))
		.mutation(async ({ ctx, input }) => {
			await load(ctx.db, input.eventId);
			const wanted = await contactTargetIds(ctx.db, input.target);
			const live = new Set(
				wanted.length === 0
					? []
					: (
							await ctx.db
								.select({ id: contact.id })
								.from(contact)
								.where(
									and(inArray(contact.id, wanted), isNull(contact.deletedAt)),
								)
						).map((r) => r.id),
			);
			const ids = [...new Set(wanted)].filter((id) => live.has(id));
			if (ids.length === 0) return { added: 0, already: 0 };
			const [{ last }] = await ctx.db
				.select({ last: max(eventGuest.position) })
				.from(eventGuest)
				.where(eq(eventGuest.eventId, input.eventId));
			const start = (last ?? -1) + 1;
			const added = await ctx.db
				.insert(eventGuest)
				.values(
					ids.map((contactId, i) => ({
						eventId: input.eventId,
						contactId,
						position: start + i,
					})),
				)
				.onConflictDoNothing()
				.returning({ contactId: eventGuest.contactId });
			if (added.length)
				await logActivity({
					actorUserId: ctx.user.id,
					entityType: "event",
					entityId: input.eventId,
					verb: "added guests",
					newValue: String(added.length),
				});
			return { added: added.length, already: ids.length - added.length };
		}),

	removeGuests: protectedProcedure
		.input(guests)
		.mutation(async ({ ctx, input }) => {
			const removed = await ctx.db
				.delete(eventGuest)
				.where(
					and(
						eq(eventGuest.eventId, input.eventId),
						inArray(eventGuest.contactId, input.contactIds),
					),
				)
				.returning({ contactId: eventGuest.contactId });
			if (removed.length)
				await logActivity({
					actorUserId: ctx.user.id,
					entityType: "event",
					entityId: input.eventId,
					verb: "removed guests",
					oldValue: String(removed.length),
				});
			return { removed: removed.length };
		}),

	reorderGuests: protectedProcedure
		.input(guests)
		.mutation(async ({ ctx, input }) => {
			const current = (await guestsOf(ctx.db, input.eventId)).map((g) => g.id);
			const sent = new Set(input.contactIds);
			if (
				sent.size !== input.contactIds.length ||
				sent.size !== current.length ||
				current.some((id) => !sent.has(id))
			)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "Send every guest of this event.",
				});
			await runWrites(
				ctx.db,
				input.contactIds.map((contactId, position) =>
					ctx.db
						.update(eventGuest)
						.set({ position })
						.where(
							and(
								eq(eventGuest.eventId, input.eventId),
								eq(eventGuest.contactId, contactId),
							),
						),
				),
			);
			return { ok: true };
		}),

	publish: protectedProcedure
		.input(z.object({ id: z.uuid(), fresh: z.boolean().optional() }))
		.mutation(async ({ ctx, input }) => {
			const row = await load(ctx.db, input.id);
			const token = await accessTokenFor(ctx.user.id, "sheets").catch(
				(error: unknown) => {
					console.error("Could not refresh the Sheets grant:", error);
					throw new TRPCError({
						code: "PRECONDITION_FAILED",
						message:
							"Google refused the Sheets connection. Reconnect it in Settings, Integrations.",
					});
				},
			);
			if (!token)
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "Connect Google Sheets in Settings, Integrations.",
				});
			const google = { fetch, token };
			const rows = guestRows(await guestsOf(ctx.db, row.id));

			let sheet =
				row.spreadsheetId && row.spreadsheetUrl && !input.fresh
					? {
							spreadsheetId: row.spreadsheetId,
							spreadsheetUrl: row.spreadsheetUrl,
						}
					: null;
			if (sheet && !(await sheetAvailable(google, sheet.spreadsheetId)))
				return { status: "gone" as const };
			if (!sheet) {
				sheet = await createSheet(google, row.name);
				await ctx.db
					.update(event)
					.set({ ...sheet, updatedAt: new Date() })
					.where(eq(event.id, row.id));
			}
			if (!(await writeSheet(google, sheet.spreadsheetId, rows)))
				return { status: "gone" as const };

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "event",
				entityId: row.id,
				verb: "published",
				newValue: sheet.spreadsheetUrl,
			});
			return { status: "published" as const, ...sheet, rows: rows.length };
		}),
});
