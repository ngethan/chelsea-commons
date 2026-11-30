import { appBaseUrl } from "@/lib/base-url";
import type { AppRouter } from "@/server/trpc/root";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import superjson from "superjson";

export const trpc = createTRPCReact<AppRouter>();

const forwardHeaders = createIsomorphicFn()
	.client((): Record<string, string> => ({}))
	.server((): Record<string, string> => {
		const HOP_BY_HOP = new Set([
			"connection",
			"content-length",
			"transfer-encoding",
			"keep-alive",
			"upgrade",
		]);

		const headers: Record<string, string> = {};
		for (const [key, value] of getRequestHeaders() as unknown as Headers) {
			if (!HOP_BY_HOP.has(key.toLowerCase())) {
				headers[key] = value;
			}
		}
		return headers;
	});

const origin = createIsomorphicFn()
	.client(() => window.location.origin)
	.server(appBaseUrl);

function links() {
	return [
		httpBatchLink({
			url: `${origin()}/api/trpc`,
			transformer: superjson,
			headers: forwardHeaders,
		}),
	];
}

export function makeTRPCClient() {
	return trpc.createClient({ links: links() });
}

export function makeVanillaClient() {
	return createTRPCClient<AppRouter>({ links: links() });
}
