import { campaign, campaignRecipient, contact } from "@/db/schema";
import { DELIVERED, recipientFilter } from "@/lib/campaign";
import {
	outgoing,
	previewRecipients,
	queueRecipients,
	recipientCounts,
	sendNextBatch,
} from "@/server/campaigns";
import { resendConfigured, resendPost } from "@/server/resend";
import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../init";

async function load(db: Ctx["db"], id: string) {
	const [row] = await db
		.select()
		.from(campaign)
		.where(eq(campaign.id, id))
		.limit(1);
	if (!row)
		throw new TRPCError({ code: "NOT_FOUND", message: "No such campaign." });
	return { ...row, filter: recipientFilter.parse(row.filter ?? {}) };
}

type Ctx = Parameters<Parameters<typeof protectedProcedure.query>[0]>[0]["ctx"];

function sendingOn() {
	if (!resendConfigured()) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "RESEND_API_KEY is not set, so sending is off.",
		});
	}
}

const postalAddress = () => process.env.MAIL_POSTAL_ADDRESS ?? null;

export const campaignsRouter = createTRPCRouter({
	status: protectedProcedure.query(() => ({ configured: resendConfigured() })),

	list: protectedProcedure.query(async ({ ctx }) => {
		return ctx.db
			.select({
				id: campaign.id,
				name: campaign.name,
				subject: campaign.subject,
				status: campaign.status,
				updatedAt: campaign.updatedAt,
				sentAt: campaign.sentAt,
				recipients: count(campaignRecipient.id),
				delivered: sql<number>`(count(*) filter (where ${inArray(
					campaignRecipient.status,
					[...DELIVERED],
				)}))::int`,
			})
			.from(campaign)
			.leftJoin(
				campaignRecipient,
				eq(campaignRecipient.campaignId, campaign.id),
			)
			.groupBy(campaign.id)
			.orderBy(desc(campaign.updatedAt));
	}),

	byId: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const row = await load(ctx.db, input.id);
			return { campaign: row, counts: await recipientCounts(ctx.db, row.id) };
		}),

	recipients: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			return ctx.db
				.select({
					id: campaignRecipient.id,
					contactId: campaignRecipient.contactId,
					name: contact.name,
					email: campaignRecipient.email,
					status: campaignRecipient.status,
					error: campaignRecipient.error,
					sentAt: campaignRecipient.sentAt,
				})
				.from(campaignRecipient)
				.innerJoin(contact, eq(contact.id, campaignRecipient.contactId))
				.where(eq(campaignRecipient.campaignId, input.id))
				.orderBy(
					sql`lower(coalesce(${contact.name}, ${campaignRecipient.email}))`,
				);
		}),

	preview: protectedProcedure
		.input(z.object({ filter: recipientFilter }))
		.query(({ ctx, input }) => previewRecipients(ctx.db, input.filter)),

	create: protectedProcedure
		.input(z.object({ filter: recipientFilter.optional() }).optional())
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.insert(campaign)
				.values({
					name: "Untitled",
					filter: input?.filter,
					createdBy: ctx.user.id,
				})
				.returning();
			return row;
		}),

	update: protectedProcedure
		.input(
			z.object({
				id: z.uuid(),
				name: z.string().trim().min(1, "A name is required.").optional(),
				subject: z.string().trim().optional(),
				body: z.string().optional(),
				filter: recipientFilter.optional(),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const { id, ...changes } = input;
			const fixedOnceSent =
				changes.subject !== undefined ||
				changes.body !== undefined ||
				changes.filter !== undefined;
			const [updated] = await ctx.db
				.update(campaign)
				.set({ ...changes, updatedAt: new Date() })
				.where(
					and(
						eq(campaign.id, id),
						fixedOnceSent ? eq(campaign.status, "draft") : undefined,
					),
				)
				.returning();
			if (updated) return updated;
			await load(ctx.db, id);
			throw new TRPCError({
				code: "CONFLICT",
				message:
					"This has been sent, so what it says and who it went to are fixed.",
			});
		}),

	remove: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const deleted = await ctx.db
				.delete(campaign)
				.where(and(eq(campaign.id, input.id), eq(campaign.status, "draft")))
				.returning({ id: campaign.id });
			if (deleted.length === 0) {
				throw new TRPCError({
					code: "CONFLICT",
					message: "This has been sent, so it is kept.",
				});
			}
			return { id: input.id };
		}),

	sendTest: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			sendingOn();
			const row = await load(ctx.db, input.id);
			if (!row.subject.trim() || !row.body.trim()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "It needs a subject and a body.",
				});
			}
			const message = outgoing(
				row,
				{
					email: ctx.user.email,
					name: ctx.user.name,
					unsubscribeToken: "0".repeat(64),
				},
				{ postalAddress: postalAddress() },
			);
			const outcome = await resendPost("/emails", message);
			if (!outcome.ok) {
				throw new TRPCError({ code: "BAD_GATEWAY", message: outcome.message });
			}
			return { to: ctx.user.email };
		}),

	send: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			sendingOn();
			const row = await load(ctx.db, input.id);
			if (row.status === "draft") {
				const queued = await queueRecipients(ctx.db, row.id, row.filter);
				if (queued === 0) {
					throw new TRPCError({
						code: "BAD_REQUEST",
						message: "Nobody to send to, or no subject and body.",
					});
				}
			}
			return recipientCounts(ctx.db, row.id);
		}),

	sendBatch: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			sendingOn();
			const row = await load(ctx.db, input.id);
			if (row.status === "draft") {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "That campaign has not been sent.",
				});
			}
			return sendNextBatch(ctx.db, row.id, { postalAddress: postalAddress() });
		}),
});
