import type { Context } from "@/server/trpc/init";
import type { createCoreCaller } from "@/server/trpc/root";

export type SignedIn = Context & { user: NonNullable<Context["user"]> };

export type Caller = ReturnType<typeof createCoreCaller>;

export async function makeCaller(ctx: SignedIn): Promise<Caller> {
	const { createCoreCaller } = await import("@/server/trpc/root");
	return createCoreCaller(ctx);
}
