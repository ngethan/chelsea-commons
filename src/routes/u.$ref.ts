import { isPrefetch } from "@/lib/bots";
import { recordClick, resolveRef } from "@/lib/tracking";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/u/$ref")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const slug = await resolveRef(params.ref);

				if (!slug) {
					return new Response("Not found", {
						status: 404,
						headers: { "cache-control": "no-store" },
					});
				}

				if (!isPrefetch(request)) await recordClick(params.ref, request);

				const destination = new URL(
					`/writing/${slug}`,
					new URL(request.url).origin,
				);

				return new Response(null, {
					status: 302,
					headers: {
						location: destination.toString(),
						"cache-control": "no-store",
					},
				});
			},
		},
	},
});
