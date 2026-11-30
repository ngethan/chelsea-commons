import { runWrites } from "@/db";
import {
	activity,
	contact,
	duplicateDismissal,
	experience,
	interaction,
	link,
	linkEvent,
	organization,
	post,
	profileSnapshot,
	user,
} from "@/db/schema";
import { isAutomatedClick } from "@/lib/bots";
import { contactPatch } from "@/lib/contact-fields";
import { experienceFields } from "@/lib/experience";
import { entriesOf, profileOf } from "@/lib/linkedin-profile";
import { formPhone } from "@/lib/phone";
import { SEGMENTS } from "@/lib/segment";
import { planPaste, rethrowIdentityTaken } from "@/server/contacts-by-address";
import { findDuplicates, findTwins, mergeContacts } from "@/server/duplicates";
import {
	allContacts,
	contactFilter,
	contactOrganizations,
	contactPage,
	contactPageInput,
	contactTarget,
	contactTargetIds,
} from "@/server/lists";
import { linkEntries, recordCreated } from "@/server/organization-names";
import { resolvePocs } from "@/server/pocs";
import { indexContacts, indexPeople, reindexQuietly } from "@/server/search";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { fieldChanges, logActivity } from "../activity";
import { type Context, createTRPCRouter, protectedProcedure } from "../init";
import { registerTags } from "./tags";

export const contactUpdateInput = contactPatch.extend({ id: z.uuid() });

function requireIdentity(row: { name?: string | null; email?: string | null }) {
	if (!row.name && !row.email) {
		throw new TRPCError({
			code: "BAD_REQUEST",
			message: "A name or an email is needed.",
		});
	}
}

export type TimelineEntry =
	| {
			kind: "edit";
			at: Date;
			verb: string;
			field: string | null;
			oldValue: string | null;
			newValue: string | null;
			actorName: string | null;
	  }
	| {
			kind: "click";
			at: Date;
			postName: string;
			postSlug: string;
			automated: boolean;
	  }
	| { kind: "interaction"; at: Date; topic: string | null; summary: string };

async function merge(
	ctx: Pick<Context, "db"> & { user: { id: string } },
	keepId: string,
	dropIds: string[],
) {
	const { keep, dropped } = await mergeContacts(ctx.db, keepId, dropIds);

	await logActivity(
		dropped.flatMap((drop) => [
			{
				actorUserId: ctx.user.id,
				entityType: "contact" as const,
				entityId: keep.id,
				verb: "merged in",
				newValue: drop.name || drop.email || drop.id,
			},
			{
				actorUserId: ctx.user.id,
				entityType: "contact" as const,
				entityId: drop.id,
				verb: "merged into",
				newValue: keep.name || keep.email || keep.id,
			},
		]),
	);

	await reindexQuietly(() =>
		indexPeople([keep.id, ...dropped.map((d) => d.id)]),
	);

	return { keptId: keep.id, merged: dropped.length };
}

export const contactsRouter = createTRPCRouter({
	list: protectedProcedure
		.input(contactPageInput)
		.query(({ ctx, input }) => contactPage(ctx.db, input)),

	organizations: protectedProcedure
		.input(contactFilter.pick({ segment: true }))
		.query(({ ctx, input }) => contactOrganizations(ctx.db, input)),

	all: protectedProcedure
		.input(z.object({ segment: z.enum(SEGMENTS).optional() }).optional())
		.query(({ ctx, input }) =>
			allContacts(ctx.db, { segment: input?.segment }),
		),
	byId: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const university = alias(organization, "university");
			const [found] = await ctx.db
				.select({
					contact,
					organization,
					university: {
						id: university.id,
						name: university.name,
						logoUrl: university.logoUrl,
						logoStyle: university.logoStyle,
					},
				})
				.from(contact)
				.leftJoin(organization, eq(organization.id, contact.organizationId))
				.leftJoin(university, eq(university.id, contact.universityId))
				.where(eq(contact.id, input.id))
				.limit(1);

			if (!found) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such contact." });
			}

			return found;
		}),

	profiles: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const rows = await ctx.db
				.select({
					id: profileSnapshot.id,
					fetchedAt: profileSnapshot.fetchedAt,
					checkedAt: profileSnapshot.checkedAt,
					outcome: profileSnapshot.outcome,
					raw: profileSnapshot.raw,
				})
				.from(profileSnapshot)
				.where(eq(profileSnapshot.contactId, input.id))
				.orderBy(desc(profileSnapshot.fetchedAt))
				.limit(100);
			return rows.map(({ raw, ...row }) => {
				const profile = profileOf(raw.body);
				return { ...row, entries: profile ? entriesOf(profile) : [] };
			});
		}),

	timeline: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }): Promise<TimelineEntry[]> => {
			const edits = await ctx.db
				.select({
					at: activity.createdAt,
					verb: activity.verb,
					field: activity.field,
					oldValue: activity.oldValue,
					newValue: activity.newValue,
					actorName: user.name,
				})
				.from(activity)
				.leftJoin(user, eq(user.id, activity.actorUserId))
				.where(
					and(
						eq(activity.entityType, "contact"),
						eq(activity.entityId, input.id),
						ne(activity.verb, "logged"),
					),
				)
				.orderBy(desc(activity.createdAt))
				.limit(200);

			const logged = await ctx.db
				.select({
					at: interaction.occurredAt,
					topic: interaction.topic,
					summary: interaction.summary,
				})
				.from(interaction)
				.where(eq(interaction.contactId, input.id))
				.orderBy(desc(interaction.occurredAt))
				.limit(200);

			const clicks = await ctx.db
				.select({
					at: linkEvent.createdAt,
					userAgent: linkEvent.userAgent,
					postName: post.name,
					postSlug: post.slug,
				})
				.from(linkEvent)
				.innerJoin(link, eq(link.ref, linkEvent.ref))
				.innerJoin(post, eq(post.id, link.postId))
				.where(eq(link.contactId, input.id))
				.orderBy(desc(linkEvent.createdAt))
				.limit(200);

			const entries: TimelineEntry[] = [
				...edits.map((e) => ({ kind: "edit" as const, ...e })),
				...clicks.map(({ userAgent, ...c }) => ({
					kind: "click" as const,
					...c,
					automated: isAutomatedClick(userAgent),
				})),
				...logged.map((l) => ({ kind: "interaction" as const, ...l })),
			];

			entries.sort((a, b) => b.at.getTime() - a.at.getTime());
			return entries;
		}),

	create: protectedProcedure
		.input(
			contactPatch.extend({
				experiences: z.array(experienceFields).max(20).optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { experiences = [], ...fields } = input;
			requireIdentity(fields);
			const tags = await registerTags(ctx.db, fields.tags ?? [], ctx.user.id);
			const pocs = await resolvePocs(ctx.db, fields.pocs ?? []);
			const linked = await linkEntries(ctx.db, experiences);
			const id = crypto.randomUUID();
			await runWrites(ctx.db, [
				ctx.db.insert(contact).values({ ...fields, id, tags, pocs }),
				...linked.writes,
				...(linked.entries.length
					? [
							ctx.db
								.insert(experience)
								.values(linked.entries.map((e) => ({ ...e, contactId: id }))),
						]
					: []),
			]).catch(rethrowIdentityTaken);
			const [row] = await ctx.db
				.select()
				.from(contact)
				.where(eq(contact.id, id));

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "contact",
				entityId: row.id,
				verb: "created",
			});

			await reindexQuietly(() => indexPeople([row.id]));
			await recordCreated(ctx.db, linked.created, ctx.user.id);

			return row;
		}),

	update: protectedProcedure
		.input(contactUpdateInput)
		.mutation(async ({ ctx, input }) => {
			const { id, ...patch } = input;

			const [before] = await ctx.db
				.select()
				.from(contact)
				.where(eq(contact.id, id))
				.limit(1);

			if (!before) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such contact." });
			}
			requireIdentity({ ...before, ...patch });
			if (patch.tags) {
				patch.tags = await registerTags(ctx.db, patch.tags, ctx.user.id);
			}
			if (patch.pocs) {
				patch.pocs = await resolvePocs(ctx.db, patch.pocs);
			}

			const phone = patch.phone !== undefined ? formPhone(patch.phone) : {};

			const [row] = await ctx.db
				.update(contact)
				.set({ ...patch, ...phone, updatedAt: new Date() })
				.where(eq(contact.id, id))
				.returning()
				.catch(rethrowIdentityTaken);

			await logActivity(
				fieldChanges(
					{ actorUserId: ctx.user.id, entityType: "contact", entityId: id },
					before,
					patch,
					[
						"name",
						"email",
						"phone",
						"status",
						"segment",
						"linkedinUrl",
						"tags",
						"pocs",
						"notes",
						"alternateEmails",
					],
				),
			);

			await reindexQuietly(() => indexPeople([id]));

			return row;
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.update(contact)
				.set({ deletedAt: new Date() })
				.where(eq(contact.id, input.id));

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "contact",
				entityId: input.id,
				verb: "deleted",
			});

			await reindexQuietly(() => indexPeople([input.id]));

			return { deleted: true };
		}),

	importPaste: protectedProcedure
		.input(z.object({ text: z.string(), segment: z.enum(SEGMENTS).optional() }))
		.mutation(async ({ ctx, input }) => {
			const { rows: planned, invalid } = await planPaste(ctx.db, input.text);
			const fresh = planned.filter((r) => !r.owner);
			const skipped = planned.filter((r) => r.owner).map((r) => r.email);
			if (fresh.length === 0) return { created: 0, skipped, invalid };

			const rows = fresh.map((r) => ({
				id: crypto.randomUUID(),
				name: r.name,
				email: r.email,
				segment: input.segment,
			}));
			const entries = fresh.flatMap((r, i) =>
				r.organization
					? [
							{
								contactId: rows[i].id,
								kind: "work" as const,
								organizationId: r.organization.id,
							},
						]
					: [],
			);
			await runWrites(ctx.db, [
				ctx.db.insert(contact).values(rows),
				...(entries.length ? [ctx.db.insert(experience).values(entries)] : []),
			]).catch(rethrowIdentityTaken);

			await logActivity(
				rows.map((row) => ({
					actorUserId: ctx.user.id,
					entityType: "contact" as const,
					entityId: row.id,
					verb: "imported",
				})),
			);

			await reindexQuietly(() => indexPeople(rows.map((row) => row.id)));

			return { created: rows.length, skipped, invalid };
		}),
	addTag: protectedProcedure
		.input(
			z.object({
				target: contactTarget,
				tag: z.string().trim().min(1).max(60),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const [name] = await registerTags(ctx.db, [input.tag], ctx.user.id);
			const touched = await ctx.db
				.update(contact)
				.set({
					tags: sql`array_append(${contact.tags}, ${name})`,
					updatedAt: new Date(),
				})
				.where(
					and(
						inArray(contact.id, await contactTargetIds(ctx.db, input.target)),
						isNull(contact.deletedAt),
						sql`not (${name} = any(${contact.tags}))`,
					),
				)
				.returning({ id: contact.id });

			await logActivity(
				touched.map((row) => ({
					actorUserId: ctx.user.id,
					entityType: "contact" as const,
					entityId: row.id,
					verb: "tagged",
					newValue: name,
				})),
			);

			if (touched.length) {
				await reindexQuietly(() =>
					indexContacts({ ids: touched.map((t) => t.id) }),
				);
			}

			return { tag: name, tagged: touched.length };
		}),

	twins: protectedProcedure
		.input(
			z.object({
				name: z.string().trim().max(200).optional(),
				email: z.string().trim().max(200).optional(),
				linkedinUrl: z.string().trim().max(500).optional(),
				exceptId: z.uuid().optional(),
			}),
		)
		.query(({ ctx, input }) => findTwins(ctx.db, input)),

	duplicates: protectedProcedure.query(({ ctx }) => findDuplicates(ctx.db)),

	merge: protectedProcedure
		.input(z.object({ keepId: z.uuid(), dropId: z.uuid() }))
		.mutation(({ ctx, input }) => merge(ctx, input.keepId, [input.dropId])),

	mergeMany: protectedProcedure
		.input(
			z.object({
				keepId: z.uuid(),
				dropIds: z.array(z.uuid()).min(1).max(20),
			}),
		)
		.mutation(({ ctx, input }) => merge(ctx, input.keepId, input.dropIds)),

	dismissDuplicate: protectedProcedure
		.input(z.object({ a: z.uuid(), b: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const [contactA, contactB] =
				input.a < input.b ? [input.a, input.b] : [input.b, input.a];
			await ctx.db
				.insert(duplicateDismissal)
				.values({ contactA, contactB, createdBy: ctx.user.id })
				.onConflictDoNothing();
			return { dismissed: true };
		}),
});
