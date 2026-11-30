import { createTRPCRouter, publicProcedure } from "../init";

export const authRouter = createTRPCRouter({
	session: publicProcedure.query(({ ctx }) =>
		ctx.user && ctx.role
			? {
					id: ctx.user.id,
					name: ctx.user.name,
					email: ctx.user.email,
					image: ctx.user.image ?? null,
					role: ctx.role,
				}
			: null,
	),
});
