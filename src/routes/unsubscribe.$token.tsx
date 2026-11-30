import { db } from "@/db";
import { checkUnsubscribeToken } from "@/lib/unsubscribe-server";
import { contactFromToken, optOut } from "@/server/unsubscribe";
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { Footer } from "../components/Footer";
import { Navbar } from "../components/Navbar";
import { Button } from "../components/ui/button";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/unsubscribe/$token")({
	validateSearch: z.object({ done: z.boolean().optional() }),
	loader: ({ params }) => checkUnsubscribeToken({ data: params.token }),
	head: () =>
		buildSeoTags({
			title: "Unsubscribe - Chelsea Commons",
			description: "Stop getting emails from Chelsea Commons.",
			path: "/unsubscribe",
			robots: "noindex, nofollow",
		}),
	server: {
		handlers: {
			POST: async ({ request, params }) => {
				const contactId = await contactFromToken(db(), params.token);
				if (!contactId) return new Response("Not found", { status: 404 });

				await optOut(db(), contactId);

				const form = await request.formData().catch(() => null);
				if (form?.get("from") === "page") {
					return new Response(null, {
						status: 303,
						headers: {
							location: `/unsubscribe/${params.token}?done=true`,
							"cache-control": "no-store",
						},
					});
				}
				return new Response(null, { status: 200 });
			},
		},
	},
	component: Unsubscribe,
});

function Unsubscribe() {
	const { valid } = Route.useLoaderData();
	const { done } = Route.useSearch();
	const { token } = Route.useParams();

	const [title, line] = !valid
		? [
				"This link does not work.",
				"Write to hey@chelseacommons.co and we will take you off the list.",
			]
		: done
			? [
					"You are unsubscribed.",
					"You will not get these emails from Chelsea Commons again.",
				]
			: [
					"Unsubscribe",
					"You will stop getting these emails from Chelsea Commons.",
				];

	return (
		<div className="min-h-screen flex flex-col">
			<Navbar />
			<main className="flex-1">
				<article className="mx-auto max-w-2xl px-6 py-12 md:py-24">
					<h1 className="text-2xl font-medium text-foreground">{title}</h1>
					<p className="mt-3 text-foreground leading-relaxed">{line}</p>
					{valid && !done && (
						<form
							method="post"
							action={`/unsubscribe/${token}`}
							className="mt-8"
						>
							<input type="hidden" name="from" value="page" />
							<Button
								type="submit"
								className="bg-foreground text-background hover:bg-foreground/90 uppercase"
							>
								Unsubscribe
							</Button>
						</form>
					)}
				</article>
			</main>
			<Footer />
		</div>
	);
}
