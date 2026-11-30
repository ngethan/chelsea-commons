import { contact, link, linkEvent, post, user } from "@/db/schema";
import { foldClicks, isAutomatedClick } from "@/lib/bots";
import { newRef } from "@/lib/tracking";
import { contactTarget, contactTargetIds } from "@/server/lists";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { logActivity } from "../activity";
import { createTRPCRouter, protectedProcedure } from "../init";

export const linksRouter = createTRPCRouter({
	createForContacts: protectedProcedure
		.input(
			z.object({
				postId: z.uuid(),
				target: contactTarget,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [target] = await ctx.db
				.select()
				.from(post)
				.where(eq(post.id, input.postId))
				.limit(1);

			if (!target) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
			}

			const ids = await contactTargetIds(ctx.db, input.target);
			const live = await ctx.db
				.select({ id: contact.id })
				.from(contact)
				.where(and(inArray(contact.id, ids), isNull(contact.deletedAt)));

			const existing = await ctx.db
				.select({ contactId: link.contactId })
				.from(link)
				.where(
					and(eq(link.postId, input.postId), inArray(link.contactId, ids)),
				);

			const already = new Set(existing.map((row) => row.contactId));
			const fresh = live.filter((row) => !already.has(row.id));

			if (fresh.length > 0) {
				await ctx.db.insert(link).values(
					fresh.map((row) => ({
						ref: newRef(),
						contactId: row.id,
						postId: input.postId,
						createdBy: ctx.user.id,
					})),
				);

				await logActivity(
					fresh.map((row) => ({
						actorUserId: ctx.user.id,
						entityType: "contact" as const,
						entityId: row.id,
						verb: "linked",
						newValue: target.name,
					})),
				);
			}

			return { created: fresh.length, existing: already.size };
		}),

	byContact: protectedProcedure
		.input(z.object({ contactId: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const rows = await ctx.db
				.select({
					id: link.id,
					ref: link.ref,
					revokedAt: link.revokedAt,
					createdAt: link.createdAt,
					postId: post.id,
					postName: post.name,
				})
				.from(link)
				.innerJoin(post, eq(post.id, link.postId))
				.where(eq(link.contactId, input.contactId))
				.orderBy(desc(link.createdAt));

			if (rows.length === 0) return [];

			const events = await ctx.db
				.select({ ref: linkEvent.ref, userAgent: linkEvent.userAgent })
				.from(linkEvent)
				.where(
					inArray(
						linkEvent.ref,
						rows.map((row) => row.ref),
					),
				);

			const clicks = foldClicks(events);
			return rows.map((row) => ({
				...row,
				clicks: clicks.get(row.ref)?.clicks ?? 0,
			}));
		}),

	history: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.select({
					id: link.id,
					ref: link.ref,
					createdAt: link.createdAt,
					revokedAt: link.revokedAt,
					issuedBy: user.name,
					contactId: contact.id,
					contactName: contact.name,
					contactEmail: contact.email,
					postName: post.name,
				})
				.from(link)
				.innerJoin(contact, eq(contact.id, link.contactId))
				.innerJoin(post, eq(post.id, link.postId))
				.leftJoin(user, eq(user.id, link.createdBy))
				.where(eq(link.id, input.id))
				.limit(1);

			if (!row) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such link." });
			}

			const events = await ctx.db
				.select({
					id: linkEvent.id,
					at: linkEvent.createdAt,
					userAgent: linkEvent.userAgent,
				})
				.from(linkEvent)
				.where(eq(linkEvent.ref, row.ref))
				.orderBy(desc(linkEvent.createdAt));

			return {
				...row,
				opens: events.map((event) => ({
					...event,
					automated: isAutomatedClick(event.userAgent),
				})),
			};
		}),

	removeOpen: protectedProcedure
		.input(z.object({ id: z.number().int() }))
		.mutation(async ({ ctx, input }) => {
			const [event] = await ctx.db
				.delete(linkEvent)
				.where(eq(linkEvent.id, input.id))
				.returning({ ref: linkEvent.ref, at: linkEvent.createdAt });

			if (!event) return { removed: false };

			const [owner] = await ctx.db
				.select({ contactId: link.contactId })
				.from(link)
				.where(eq(link.ref, event.ref))
				.limit(1);

			if (owner) {
				await logActivity({
					actorUserId: ctx.user.id,
					entityType: "contact",
					entityId: owner.contactId,
					verb: "removed an open",
					oldValue: event.at.toISOString(),
				});
			}

			return { removed: true };
		}),

	revoke: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.update(link)
				.set({ revokedAt: new Date() })
				.where(and(eq(link.id, input.id), isNull(link.revokedAt)))
				.returning({ contactId: link.contactId, ref: link.ref });

			if (!row) return { revoked: false };

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "contact",
				entityId: row.contactId,
				verb: "revoked a link",
				oldValue: row.ref,
			});

			return { revoked: true };
		}),
});
