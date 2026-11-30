import { application } from "@/db/schema";
import { APPLICATION_STAGES } from "@/lib/application";
import { emailAddress } from "@/lib/email";
import { applyPlan, planImport } from "@/server/application-import";
import { setStages } from "@/server/applications";
import {
	applicationPage,
	applicationPageInput,
	applicationRow,
	applicationTarget,
	applicationTargetIds,
} from "@/server/lists";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { logActivity } from "../activity";
import { createTRPCRouter, protectedProcedure } from "../init";

const cell = z
	.string()
	.trim()
	.max(2000)
	.nullable()
	.transform((v) => v || null);

const importRow = z.object({
	row: z.number().int().min(1),
	email: emailAddress,
	name: cell,
	phone: cell,
	university: cell,
	linkedinUrl: cell,
	organization: cell,
	title: cell,
	submittedAt: z.date().nullable(),
	answers: z
		.array(
			z.object({
				question: z.string().max(1000),
				answer: z.string().max(50_000),
			}),
		)
		.max(500),
});

const label = z
	.string()
	.trim()
	.min(1)
	.max(100)
	.transform((v) => v.replace(/\s+/g, " "));

const MAX_ROWS = 250;

export const applicationsRouter = createTRPCRouter({
	cycles: protectedProcedure.query(async ({ ctx }) => {
		const latest = sql<string>`max(coalesce(${application.submittedAt}, ${application.createdAt}))`;
		return ctx.db
			.select({
				program: application.program,
				cycle: application.cycle,
				latest,
			})
			.from(application)
			.groupBy(application.program, application.cycle)
			.orderBy(desc(latest), application.program, application.cycle);
	}),

	review: protectedProcedure
		.input(applicationPageInput)
		.query(({ ctx, input }) => applicationPage(ctx.db, input)),

	reviewRow: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(({ ctx, input }) => applicationRow(ctx.db, input.id)),

	byContact: protectedProcedure
		.input(z.object({ contactId: z.uuid() }))
		.query(async ({ ctx, input }) => {
			return ctx.db
				.select()
				.from(application)
				.where(eq(application.contactId, input.contactId))
				.orderBy(
					sql`${application.submittedAt} desc nulls last`,
					desc(application.createdAt),
				);
		}),

	import: protectedProcedure
		.input(
			z.object({
				program: label,
				cycle: label,
				dryRun: z.boolean(),
				last: z.boolean().default(false),
				rows: z.array(importRow).min(1).max(MAX_ROWS),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const plan = await planImport(ctx.db, input);
			return input.dryRun ? plan.summary : applyPlan(ctx.db, plan, ctx.user.id);
		}),

	setStages: protectedProcedure
		.input(
			z.object({
				target: applicationTarget,
				stage: z.enum(APPLICATION_STAGES),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const entries = await setStages(ctx.db, {
				ids: await applicationTargetIds(ctx.db, input.target),
				stage: input.stage,
				actorUserId: ctx.user.id,
			});
			await logActivity(entries);
			return { changed: entries.length };
		}),
});
