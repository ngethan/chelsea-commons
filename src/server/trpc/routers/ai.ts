import { aiConversation } from "@/db/schema";
import { MAX_OPERATIONS, operationSchema } from "@/lib/ai-operations";
import {
	MAX_CONVERSATION_BYTES,
	savedConversation,
	savedConversationInput,
} from "@/lib/ai-protocol";
import { applyOperations } from "@/server/ai/apply";
import { makeCaller } from "@/server/ai/caller";
import { MODEL } from "@/server/ai/chat";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../init";

export const aiRouter = createTRPCRouter({
	status: protectedProcedure.query(() => ({
		configured: Boolean(process.env.ANTHROPIC_API_KEY),
		model: MODEL,
	})),

	applyProposal: protectedProcedure
		.input(
			z.object({
				operations: z.array(operationSchema).min(1).max(MAX_OPERATIONS),
			}),
		)
		.mutation(async ({ ctx, input }) => {
			const caller = await makeCaller(ctx);
			return applyOperations(input.operations, { ctx, caller });
		}),

	conversations: protectedProcedure.query(async ({ ctx }) => {
		return ctx.db
			.select({
				id: aiConversation.id,
				title: aiConversation.title,
				createdAt: aiConversation.createdAt,
				updatedAt: aiConversation.updatedAt,
				messages: sql<number>`jsonb_array_length(${aiConversation.state} -> 'transcript')`,
			})
			.from(aiConversation)
			.where(eq(aiConversation.userId, ctx.user.id))
			.orderBy(desc(aiConversation.updatedAt))
			.limit(100);
	}),

	conversation: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.query(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.select()
				.from(aiConversation)
				.where(
					and(
						eq(aiConversation.id, input.id),
						eq(aiConversation.userId, ctx.user.id),
					),
				)
				.limit(1);
			if (!row) {
				throw new TRPCError({
					code: "NOT_FOUND",
					message: "No such conversation.",
				});
			}
			const state = savedConversation.safeParse(row.state);
			if (!state.success) {
				console.error("[ai] unreadable conversation", row.id, state.error);
				throw new TRPCError({
					code: "UNPROCESSABLE_CONTENT",
					message: "This conversation could not be read.",
				});
			}
			return { ...row, state: state.data };
		}),

	saveConversation: protectedProcedure
		.input(
			z.object({
				id: z.uuid().optional(),
				title: z.string().trim().min(1).max(120),
				state: savedConversationInput,
			}),
		)
		.mutation(async ({ ctx, input }) => {
			if (JSON.stringify(input.state).length > MAX_CONVERSATION_BYTES) {
				throw new TRPCError({
					code: "PAYLOAD_TOO_LARGE",
					message: "This conversation is too long to keep. Start a new one.",
				});
			}

			if (input.id) {
				const [row] = await ctx.db
					.update(aiConversation)
					.set({
						title: input.title,
						state: input.state,
						updatedAt: new Date(),
					})
					.where(
						and(
							eq(aiConversation.id, input.id),
							eq(aiConversation.userId, ctx.user.id),
						),
					)
					.returning({ id: aiConversation.id });
				if (row) return row;
			}

			const [row] = await ctx.db
				.insert(aiConversation)
				.values({
					userId: ctx.user.id,
					title: input.title,
					state: input.state,
				})
				.returning({ id: aiConversation.id });
			return row;
		}),

	removeConversation: protectedProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			await ctx.db
				.delete(aiConversation)
				.where(
					and(
						eq(aiConversation.id, input.id),
						eq(aiConversation.userId, ctx.user.id),
					),
				);
			return { deleted: true };
		}),
});
