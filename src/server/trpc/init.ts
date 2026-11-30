import { db } from "@/db";
import { auth, rosterRole } from "@/lib/auth";
import { isAdmin } from "@/lib/roles";
import { TRPCError, initTRPC } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

export async function createTRPCContext(opts: { headers: Headers }) {
	const session = await auth()
		.api.getSession({ headers: opts.headers })
		.catch(() => null);

	const user = session?.user ?? null;
	const role = user
		? await rosterRole(user.email).catch((error: unknown) => {
				console.error("Could not read the role for the session:", error);
				return null;
			})
		: null;

	return {
		headers: opts.headers,
		user,
		role,
		db: db(),
	};
}

export type Context = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<Context>().create({
	transformer: superjson,
	errorFormatter({ shape, error }) {
		return {
			...shape,
			data: {
				...shape.data,
				zod: error.cause instanceof ZodError ? error.cause.flatten() : null,
			},
		};
	},
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;

export const publicProcedure = t.procedure;

export const protectedProcedure = t.procedure.use(({ ctx, type, next }) => {
	if (!ctx.user) {
		throw new TRPCError({
			code: "UNAUTHORIZED",
			message: "Sign in again, your session expired.",
		});
	}
	if (!ctx.role) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "That account is not on the list.",
		});
	}
	if (type === "mutation" && ctx.role === "viewer") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Viewers cannot make changes.",
		});
	}
	return next({ ctx: { ...ctx, user: ctx.user, role: ctx.role } });
});

export const adminProcedure = protectedProcedure.use(({ ctx, next }) => {
	if (!isAdmin(ctx.role)) {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only an admin can do that.",
		});
	}
	return next({ ctx });
});

export const ownerProcedure = protectedProcedure.use(({ ctx, next }) => {
	if (ctx.role !== "owner") {
		throw new TRPCError({
			code: "FORBIDDEN",
			message: "Only an owner can do that.",
		});
	}
	return next({ ctx });
});
