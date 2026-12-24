import { createFileRoute } from "@tanstack/react-router";
import { Home } from "../rebrand/Home";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/rebrand/")({
	head: () => ({
		...buildSeoTags({
			title: "Chelsea Commons",
			description:
				"A community of young, ambitious builders, operators, and founders in New York and San Francisco.",
			path: "/rebrand",
			imagePath: "/rebrand/og.png",
			robots: "noindex",
		}),
		styles: [{ children: "#loading-screen{display:none}" }],
	}),
	component: Home,
});
