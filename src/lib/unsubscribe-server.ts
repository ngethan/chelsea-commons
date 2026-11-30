import { db } from "@/db";
import { contactFromToken } from "@/server/unsubscribe";
import { createServerFn } from "@tanstack/react-start";

export const checkUnsubscribeToken = createServerFn({ method: "GET" })
	.inputValidator((token: string) => token)
	.handler(async ({ data }) => ({
		valid: (await contactFromToken(db(), data)) !== null,
	}));
