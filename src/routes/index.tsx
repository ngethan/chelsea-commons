import { createFileRoute } from "@tanstack/react-router";
import { Film } from "../components/film/Film";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/")({
	head: () => {
		const seo = buildSeoTags({
			title: "Chelsea Commons",
			description:
				"A community of young, ambitious builders, operators, and founders in New York and San Francisco.",
			path: "/",
		});
		return {
			...seo,
			meta: [...seo.meta, { name: "theme-color", content: "#000000" }],
			links: [
				...seo.links,
				{
					rel: "preload",
					as: "font",
					type: "font/woff2",
					href: "/fonts/NeueMontreal-Medium.woff2",
					crossOrigin: "anonymous" as const,
				},
			],
			// The film paints its own first frame, so the loading screen steps aside.
			styles: [
				{
					children:
						"html,body{background-color:#000!important}#loading-screen{display:none!important}",
				},
			],
		};
	},
	component: Film,
});
