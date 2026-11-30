import { integration } from "@/db/schema";
import {
	INTEGRATIONS,
	PROVIDERS,
	type Provider,
	isProvider,
	missingScopes,
	revoke,
	scopeLabel,
} from "@/server/integrations/google";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { createTRPCRouter, protectedProcedure } from "../init";

const provider = z.custom<Provider>(isProvider, "Unknown integration.");

export const integrationsRouter = createTRPCRouter({
	list: protectedProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				provider: integration.provider,
				email: integration.email,
				scopes: integration.scopes,
				connectedAt: integration.connectedAt,
			})
			.from(integration)
			.where(eq(integration.userId, ctx.user.id));

		return PROVIDERS.map((key) => {
			const row = rows.find((r) => r.provider === key);
			return {
				provider: key,
				label: INTEGRATIONS[key].label,
				email: row?.email ?? null,
				connectedAt: row?.connectedAt ?? null,
				scopes: (row?.scopes ?? []).map((s) => ({
					scope: s,
					label: scopeLabel(s),
				})),
				stale: row ? missingScopes(key, row.scopes).length > 0 : false,
			};
		});
	}),

	disconnect: protectedProcedure
		.input(z.object({ provider }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.select({ id: integration.id, refreshToken: integration.refreshToken })
				.from(integration)
				.where(
					and(
						eq(integration.userId, ctx.user.id),
						eq(integration.provider, input.provider),
					),
				)
				.limit(1);
			if (!row) {
				throw new TRPCError({ code: "NOT_FOUND", message: "Not connected." });
			}

			await revoke(row.refreshToken).catch((error: unknown) => {
				console.error(`Could not revoke ${input.provider} at Google:`, error);
			});
			await ctx.db.delete(integration).where(eq(integration.id, row.id));
			return { ok: true };
		}),
});
