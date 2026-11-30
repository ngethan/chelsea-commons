import type { Db } from "@/db";
import { contact, link, linkEvent, post, postRevision } from "@/db/schema";
import { foldClicks } from "@/lib/bots";
import { EMPTY_DOC } from "@/lib/post-doc";
import {
	POST_KINDS,
	type POST_STATUSES,
	POST_VISIBILITIES,
	slugify,
	visibilityFor,
} from "@/lib/post-state";
import { indexPosts, reindexQuietly } from "@/server/search";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { fieldChanges, logActivity } from "../activity";
import { adminProcedure, createTRPCRouter, protectedProcedure } from "../init";

const docInput = z.object({ type: z.literal("doc") }).loose();

const blank = z
	.string()
	.trim()
	.nullish()
	.transform((v) => v || null);

const postInput = z.object({
	name: z.string().trim().min(1, "A title is required."),
	description: blank,
	subtitle: blank,
	dateLabel: blank,
	doc: docInput,
	kind: z.enum(POST_KINDS),
	visibility: z.enum(POST_VISIBILITIES),
});

const ids = z.array(z.uuid()).min(1).max(200);

const slugInput = z
	.string()
	.trim()
	.transform(slugify)
	.refine((v) => v.length > 0, "A slug is required.");

async function load(db: Db, id: string) {
	const [row] = await db.select().from(post).where(eq(post.id, id)).limit(1);
	if (!row)
		throw new TRPCError({ code: "NOT_FOUND", message: "No such post." });
	return row;
}

async function freeSlug(db: Db, wanted: string, exceptId?: string) {
	for (let n = 0; ; n++) {
		const candidate = n === 0 ? wanted : `${wanted}-${n + 1}`;
		const [taken] = await db
			.select({ id: post.id })
			.from(post)
			.where(
				exceptId
					? and(eq(post.slug, candidate), ne(post.id, exceptId))
					: eq(post.slug, candidate),
			)
			.limit(1);
		if (!taken) return candidate;
	}
}

export const postsRouter = createTRPCRouter({
	list: protectedProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				id: post.id,
				slug: post.slug,
				name: post.name,
				description: post.description,
				status: post.status,
				visibility: post.visibility,
				kind: post.kind,
				publishedAt: post.publishedAt,
				updatedAt: post.updatedAt,
				ref: link.ref,
				linkCreatedAt: link.createdAt,
				eventId: linkEvent.id,
				eventAgent: linkEvent.userAgent,
			})
			.from(post)
			.leftJoin(link, eq(link.postId, post.id))
			.leftJoin(linkEvent, eq(linkEvent.ref, link.ref))
			.orderBy(desc(post.updatedAt));

		const byPost = new Map<
			string,
			{
				id: string;
				slug: string;
				name: string;
				description: string | null;
				status: (typeof POST_STATUSES)[number];
				visibility: (typeof POST_VISIBILITIES)[number];
				kind: (typeof POST_KINDS)[number];
				publishedAt: Date | null;
				updatedAt: Date;
				sentAt: Date | null;
				recipients: Set<string>;
			}
		>();
		const events: Array<{ ref: string; userAgent: string | null }> = [];

		for (const row of rows) {
			let entry = byPost.get(row.id);
			if (!entry) {
				entry = {
					id: row.id,
					slug: row.slug,
					name: row.name,
					description: row.description,
					status: row.status,
					visibility: row.visibility,
					kind: row.kind,
					publishedAt: row.publishedAt,
					updatedAt: row.updatedAt,
					sentAt: null,
					recipients: new Set(),
				};
				byPost.set(row.id, entry);
			}

			if (row.ref) entry.recipients.add(row.ref);

			if (
				row.linkCreatedAt &&
				(!entry.sentAt || row.linkCreatedAt < entry.sentAt)
			) {
				entry.sentAt = row.linkCreatedAt;
			}

			if (row.ref && row.eventId !== null) {
				events.push({ ref: row.ref, userAgent: row.eventAgent });
			}
		}

		const clicks = foldClicks(events);
		return [...byPost.values()].map(({ recipients, ...entry }) => ({
			...entry,
			recipients: recipients.size,
			opened: [...recipients].filter((ref) => clicks.has(ref)).length,
		}));
	}),

	byId: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const row = await load(ctx.db, input.id);

			const links = await ctx.db
				.select({
					id: link.id,
					ref: link.ref,
					revokedAt: link.revokedAt,
					createdAt: link.createdAt,
					contactId: contact.id,
					contactName: contact.name,
					contactEmail: contact.email,
				})
				.from(link)
				.innerJoin(contact, eq(contact.id, link.contactId))
				.where(eq(link.postId, input.id))
				.orderBy(asc(contact.email));

			const events = await ctx.db
				.select({
					ref: linkEvent.ref,
					at: linkEvent.createdAt,
					userAgent: linkEvent.userAgent,
				})
				.from(linkEvent)
				.innerJoin(link, eq(link.ref, linkEvent.ref))
				.where(eq(link.postId, input.id))
				.orderBy(asc(linkEvent.createdAt));

			const stats = foldClicks(events);

			return {
				post: row,
				recipients: links.map((entry) => ({
					...entry,
					clicks: stats.get(entry.ref)?.clicks ?? 0,
					firstClickAt: stats.get(entry.ref)?.firstAt ?? null,
				})),
			};
		}),

	create: adminProcedure
		.input(z.object({ name: z.string().trim().default("") }).optional())
		.mutation(async ({ ctx, input }) => {
			const name = input?.name?.trim() || "Untitled";

			const [row] = await ctx.db
				.insert(post)
				.values({
					slug: await freeSlug(ctx.db, slugify(name) || "untitled"),
					name,
					doc: EMPTY_DOC,
					createdBy: ctx.user.id,
				})
				.returning();

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "post",
				entityId: row.id,
				verb: "created",
				newValue: row.name,
			});

			return row;
		}),

	update: adminProcedure
		.input(
			postInput.partial().extend({ id: z.uuid(), slug: slugInput.optional() }),
		)
		.mutation(async ({ ctx, input }) => {
			const { id, ...patch } = input;
			const before = await load(ctx.db, id);
			const published = before.status === "published";

			if (patch.slug && published && patch.slug !== before.slug) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "A published post keeps its address.",
				});
			}

			const kind = patch.kind ?? before.kind;
			const slug =
				published || patch.slug === undefined
					? before.slug
					: await freeSlug(ctx.db, patch.slug, id);

			const [row] = await ctx.db
				.update(post)
				.set({
					...patch,
					slug,
					visibility: visibilityFor(
						kind,
						patch.visibility ?? before.visibility,
					),
					updatedAt: new Date(),
				})
				.where(eq(post.id, id))
				.returning();

			await logActivity(
				fieldChanges(
					{ actorUserId: ctx.user.id, entityType: "post", entityId: id },
					before,
					{ ...patch, slug },
					[
						"name",
						"slug",
						"description",
						"subtitle",
						"dateLabel",
						"kind",
						"visibility",
					],
				),
			);

			await reindexQuietly(() => indexPosts({ ids: [id] }));

			return row;
		}),

	publish: adminProcedure
		.input(z.object({ ids }))
		.mutation(async ({ ctx, input }) => {
			const rows = await ctx.db
				.select()
				.from(post)
				.where(and(inArray(post.id, input.ids), eq(post.status, "draft")));

			if (rows.length === 0) return { published: 0, skipped: input.ids.length };

			const published = rows.map((row) => row.id);
			await ctx.db.batch([
				ctx.db.insert(postRevision).values(
					rows.map((row) => ({
						postId: row.id,
						name: row.name,
						doc: row.doc,
						createdBy: ctx.user.id,
					})),
				),
				ctx.db
					.update(post)
					.set({
						status: "published",
						publishedAt: sql`coalesce(${post.publishedAt}, now())`,
						updatedAt: new Date(),
					})
					.where(inArray(post.id, published)),
			]);

			await logActivity(
				rows.map((row) => ({
					actorUserId: ctx.user.id,
					entityType: "post" as const,
					entityId: row.id,
					verb: "published",
					newValue: row.slug,
				})),
			);

			await reindexQuietly(() => indexPosts({ ids: published }));

			return {
				published: rows.length,
				skipped: input.ids.length - rows.length,
			};
		}),

	unpublish: adminProcedure
		.input(z.object({ ids }))
		.mutation(async ({ ctx, input }) => {
			const rows = await ctx.db
				.update(post)
				.set({ status: "draft", updatedAt: new Date() })
				.where(and(inArray(post.id, input.ids), eq(post.status, "published")))
				.returning({ id: post.id, slug: post.slug });

			await logActivity(
				rows.map((row) => ({
					actorUserId: ctx.user.id,
					entityType: "post" as const,
					entityId: row.id,
					verb: "unpublished",
					oldValue: row.slug,
				})),
			);

			return {
				unpublished: rows.length,
				skipped: input.ids.length - rows.length,
			};
		}),

	setVisibility: adminProcedure
		.input(z.object({ ids, visibility: z.enum(POST_VISIBILITIES) }))
		.mutation(async ({ ctx, input }) => {
			const rows = await ctx.db
				.update(post)
				.set({ visibility: input.visibility, updatedAt: new Date() })
				.where(and(inArray(post.id, input.ids), eq(post.kind, "post")))
				.returning({ id: post.id, slug: post.slug });

			await logActivity(
				rows.map((row) => ({
					actorUserId: ctx.user.id,
					entityType: "post" as const,
					entityId: row.id,
					verb: "updated",
					field: "visibility",
					newValue: input.visibility,
				})),
			);

			return { changed: rows.length, skipped: input.ids.length - rows.length };
		}),

	remove: adminProcedure
		.input(z.object({ ids }))
		.mutation(async ({ ctx, input }) => {
			const sent = new Set(
				(
					await ctx.db
						.select({ postId: link.postId })
						.from(link)
						.where(inArray(link.postId, input.ids))
				).map((row) => row.postId),
			);

			const rows = await ctx.db
				.select({ id: post.id, name: post.name })
				.from(post)
				.where(inArray(post.id, input.ids));

			const deletable = rows.filter((row) => !sent.has(row.id));
			if (deletable.length > 0) {
				await ctx.db.delete(post).where(
					inArray(
						post.id,
						deletable.map((row) => row.id),
					),
				);

				await logActivity(
					deletable.map((row) => ({
						actorUserId: ctx.user.id,
						entityType: "post" as const,
						entityId: row.id,
						verb: "deleted",
						oldValue: row.name,
					})),
				);
			}

			return {
				deleted: deletable.length,
				kept: rows.filter((row) => sent.has(row.id)).map((row) => row.name),
			};
		}),
});
