import { violates } from "@/db";
import { invitedUser, session, user } from "@/db/schema";
import { emailAddress as email } from "@/lib/email";
import { DEFAULT_ROLE, ROLES, assignableRoles } from "@/lib/roles";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { logActivity } from "../activity";
import {
	adminProcedure,
	createTRPCRouter,
	ownerProcedure,
	protectedProcedure,
} from "../init";

const role = z.enum(ROLES);

export const accessRouter = createTRPCRouter({
	users: protectedProcedure.query(async ({ ctx }) => {
		return ctx.db
			.select({
				id: user.id,
				name: user.name,
				email: user.email,
				image: user.image,
			})
			.from(user)
			.orderBy(asc(user.name));
	}),

	list: protectedProcedure.query(async ({ ctx }) => {
		const rows = await ctx.db
			.select({
				id: invitedUser.id,
				email: invitedUser.email,
				role: invitedUser.role,
				createdAt: invitedUser.createdAt,
				revokedAt: invitedUser.revokedAt,
				userId: user.id,
				name: user.name,
				image: user.image,
				signedInAt: user.createdAt,
			})
			.from(invitedUser)
			.leftJoin(
				user,
				eq(sql`lower(${user.email})`, sql`lower(${invitedUser.email})`),
			)
			.orderBy(desc(invitedUser.createdAt));

		return rows.map((row) => ({
			...row,
			isYou: row.userId === ctx.user.id,
		}));
	}),

	invite: adminProcedure
		.input(z.object({ email, role: role.default(DEFAULT_ROLE) }))
		.mutation(async ({ ctx, input }) => {
			if (!assignableRoles(ctx.role).includes(input.role)) {
				throw new TRPCError({
					code: "FORBIDDEN",
					message: "Only an owner can invite somebody as that.",
				});
			}

			const [, [row]] = await ctx.db
				.batch([
					ctx.db
						.delete(invitedUser)
						.where(
							and(
								eq(sql`lower(${invitedUser.email})`, input.email),
								isNotNull(invitedUser.revokedAt),
							),
						),
					ctx.db
						.insert(invitedUser)
						.values({
							email: input.email,
							role: input.role,
							invitedBy: ctx.user.id,
						})
						.returning(),
				])
				.catch((err: unknown) => {
					if (violates(err, "one_invite_per_email")) {
						throw new TRPCError({
							code: "CONFLICT",
							message: "That address is already on the list.",
						});
					}
					throw err;
				});

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "invite",
				entityId: row.id,
				verb: "invited",
				newValue: `${row.email} (${row.role})`,
			});

			return row;
		}),

	setRole: ownerProcedure
		.input(z.object({ id: z.uuid(), role }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.select()
				.from(invitedUser)
				.where(eq(invitedUser.id, input.id))
				.limit(1);

			if (!row) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such invite." });
			}

			if (row.email.toLowerCase() === ctx.user.email.toLowerCase()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "That is your own role. Have another owner change it.",
				});
			}

			if (row.role === input.role) return row;

			const [updated] = await ctx.db
				.update(invitedUser)
				.set({ role: input.role })
				.where(eq(invitedUser.id, input.id))
				.returning();

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "invite",
				entityId: row.id,
				verb: "updated",
				field: "role",
				oldValue: row.role,
				newValue: input.role,
			});

			return updated;
		}),

	revoke: ownerProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.select()
				.from(invitedUser)
				.where(eq(invitedUser.id, input.id))
				.limit(1);

			if (!row) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such invite." });
			}

			if (row.email.toLowerCase() === ctx.user.email.toLowerCase()) {
				throw new TRPCError({
					code: "BAD_REQUEST",
					message: "That is your own account. Have somebody else remove you.",
				});
			}

			await ctx.db
				.update(invitedUser)
				.set({ revokedAt: new Date() })
				.where(eq(invitedUser.id, input.id));

			const [account] = await ctx.db
				.select({ id: user.id })
				.from(user)
				.where(eq(sql`lower(${user.email})`, row.email.toLowerCase()))
				.limit(1);

			if (account) {
				await ctx.db.delete(session).where(eq(session.userId, account.id));
			}

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "invite",
				entityId: row.id,
				verb: "revoked",
				oldValue: row.email,
			});

			return { revoked: true };
		}),

	restore: ownerProcedure
		.input(z.object({ id: z.uuid() }))
		.mutation(async ({ ctx, input }) => {
			const [row] = await ctx.db
				.update(invitedUser)
				.set({ revokedAt: null })
				.where(eq(invitedUser.id, input.id))
				.returning();

			if (!row) {
				throw new TRPCError({ code: "NOT_FOUND", message: "No such invite." });
			}

			await logActivity({
				actorUserId: ctx.user.id,
				entityType: "invite",
				entityId: row.id,
				verb: "restored",
				newValue: row.email,
			});

			return row;
		}),
});
