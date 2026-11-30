import { type Db, runWrites } from "@/db";
import { contact, experience, organization } from "@/db/schema";
import { keyIndex, organizationKey } from "@/lib/organization-key";
import { ORGANIZATION_KINDS } from "@/lib/organization-kind";
import { byRecency, idsOf, peopleAt } from "@/server/experience";
import {
	allOrganizations,
	experiencePhaseSql,
	organizationPage,
	organizationPageInput,
	organizationTarget,
	organizationTargetIds,
} from "@/server/lists";
import { NO_LOGO, fillLogos, missingLogos } from "@/server/logos";
import {
	asWritten,
	recordCreated,
	resolveNames,
	saveNames,
} from "@/server/organization-names";
import {
	applyTidy,
	planTidy,
	removeStatements,
	tidyPlan,
} from "@/server/organization-tidy";
import {
	indexContacts,
	indexOrganizations,
	reindexQuietly,
} from "@/server/search";
import { storageConfigured } from "@/server/storage";
import { TRPCError } from "@trpc/server";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { fieldChanges, logActivity } from "../activity";
import { adminProcedure, createTRPCRouter, protectedProcedure } from "../init";

const kind = z.enum(ORGANIZATION_KINDS);

const orgInput = z.object({
	name: z.string().trim().min(1, "A name is required."),
	domain: z
		.string()
		.trim()
		.toLowerCase()
		.transform((v) => v.replace(/^@/, ""))
		.nullish()
		.transform((v) => v || null),
	notes: z
		.string()
		.trim()
		.nullish()
		.transform((v) => v || null),
	kind: kind.optional(),
});

export const organizationsRouter = createTRPCRouter({
	list: protectedProcedure
		.input(organizationPageInput)
		.query(({ ctx, input }) => organizationPage(ctx.db, input)),

	all: protectedProcedure.query(({ ctx }) => allOrganizations(ctx.db)),
	byId: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.select()
				.from(organization)
				.where(eq(organization.id, input.id))
				.limit(1);

			if (!row) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "No such organization.",
				});
			}

			const members = await ctx.db
				.select({
					id: experience.id,
					contactId: contact.id,
					name: contact.name,
					email: contact.email,
					image: contact.image,
					status: contact.status,
					segment: contact.segment,
					title: experience.title,
					startOn: experience.startOn,
					endOn: experience.endOn,
					phase: experiencePhaseSql,
				})
				.from(experience)
				.innerJoin(contact, eq(contact.id, experience.contactId))
				.where(
					and(
						eq(experience.organizationId, input.id),
						isNull(contact.deletedAt),
					),
				)
				.orderBy(...byRecency);

			return { organization: row, members };
		}),

	create: protectedProcedure
		.input(orgInput)
		.mutation(async ({ ctx, input }) => {
			const sameKind = await ctx.db
				.select({
					id: organization.id,
					name: organization.name,
					aliases: organization.aliases,
				})
				.from(organization)
				.where(eq(organization.kind, input.kind ?? "company"))
				.orderBy(organization.createdAt);
			const existing = keyIndex(sameKind).get(organizationKey(input.name));
			if (existing) {
				const [row] = await ctx.db
					.select()
					.from(organization)
					.where(eq(organization.id, existing));
				return row;
			}

			const [row] = await ctx.db.insert(organization).values(input).returning();
			await recordCreated(ctx.db, [row.id], ctx.user.id);
			return row;
		}),

	update: protectedProcedure
		.input(orgInput.omit({ kind: true }).partial().extend({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const { id, ...patch } = input;

			const [before] = await ctx.db
				.select()
				.from(organization)
				.where(eq(organization.id, id))
				.limit(1);

			if (!before) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "No such organization.",
				});
			}

			const moved =
				patch.domain !== undefined && patch.domain !== before.domain;
			const [row] = await ctx.db
				.update(organization)
				.set({ ...patch, ...(moved ? NO_LOGO : {}), updatedAt: new Date() })
				.where(eq(organization.id, id))
				.returning();
			if (moved) await fillLogos(ctx.db, [id], { budgetMs: 6000 });

			await logActivity(
				fieldChanges(
					{
						actorUserId: ctx.user.id,
						entityType: "organization",
						entityId: id,
					},
					before,
					patch,
					["name", "domain", "notes"],
				),
			);

			await reindexQuietly(async () => {
				await indexOrganizations({ ids: [id] });
				if (before.name !== row.name)
					await indexContacts({ ids: idsOf(await peopleAt(ctx.db, [id])) });
			});

			return row;
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await removeOrganizations(ctx, [input.id]);
			return { deleted: true };
		}),

	resolve: protectedProcedure
		.input(z.object({ name: z.string().trim().min(1).max(200), kind }))
		.mutation(async ({ ctx, input }) => {
			const resolution = asWritten(
				await resolveNames(ctx.db, input.kind, [input.name]),
			);
			const named = resolution.names.get(input.name) ?? [];
			if (named.length !== 1)
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: named.length
						? `"${input.name}" names ${named.map((n) => n.name).join(" and ")}. Add them one at a time.`
						: `"${input.name}" does not read as a real ${input.kind}.`,
				});
			const [only] = named;
			const saved = saveNames(ctx.db, input.kind, resolution);
			await runWrites(ctx.db, saved.writes);
			await recordCreated(ctx.db, saved.created, ctx.user.id);
			return { id: only.id, name: only.name, created: only.isNew };
		}),

	tidyPlan: adminProcedure
		.input(z.object({ kind }))
		.mutation(({ ctx, input }) => planTidy(ctx.db, input.kind)),

	tidyApply: adminProcedure
		.input(z.object({ plan: tidyPlan }))
		.mutation(async ({ ctx, input }) => {
			const result = await applyTidy(ctx.db, input.plan);
			await logActivity(
				input.plan.groups.flatMap((g) =>
					g.keepId && g.mergeIds.length > 0
						? [
								{
									actorUserId: ctx.user.id,
									entityType: "organization" as const,
									entityId: g.keepId,
									verb: "merged",
									newValue: g.members.join(", ").slice(0, 2000),
								},
							]
						: [],
				),
			);
			await reindexQuietly(async () => {
				if (result.touched.length === 0) return;
				await indexOrganizations({ ids: result.touched });
				await indexContacts({
					ids: idsOf(await peopleAt(ctx.db, result.touched)),
				});
			});
			const { touched: _, ...counts } = result;
			return counts;
		}),

	fetchLogos: adminProcedure
		.input(
			z.object({
				after: z.uuid().nullable(),
				again: z.boolean().default(false),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (!storageConfigured())
				throw new TRPCError({
					code: "PRECONDITION_FAILED",
					message: "R2 storage is not configured, so logos are off.",
				});
			const ids = await missingLogos(ctx.db, input.after, 24, input.again);
			const fetched = await fillLogos(ctx.db, ids, {
				budgetMs: 40_000,
				again: input.again,
			});
			return {
				tried: ids.length,
				fetched,
				next: ids.length === 24 ? ids[ids.length - 1] : null,
			};
		}),

	removeMany: protectedProcedure
		.input(z.object({ target: organizationTarget }))
		.mutation(async ({ ctx, input }) => {
			const ids = await organizationTargetIds(ctx.db, input.target);
			await removeOrganizations(ctx, ids);
			return { deleted: ids.length };
		}),
});

async function removeOrganizations(
	ctx: { db: Db; user: { id: string } },
	ids: string[],
) {
	const members = idsOf(await peopleAt(ctx.db, ids));

	await ctx.db.batch(removeStatements(ctx.db, inArray(organization.id, ids)));

	await logActivity(
		ids.map((id) => ({
			actorUserId: ctx.user.id,
			entityType: "organization" as const,
			entityId: id,
			verb: "deleted",
		})),
	);

	if (members.length)
		await reindexQuietly(() => indexContacts({ ids: members }));
}
