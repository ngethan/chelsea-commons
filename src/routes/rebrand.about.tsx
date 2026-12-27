import { createFileRoute } from "@tanstack/react-router";
import { About } from "../rebrand/About";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/rebrand/about")({
	head: () =>
		buildSeoTags({
			title: "Who we are - Chelsea Commons",
			description:
				"Ambitious students living together each summer. We started with one apartment in Chelsea, and we're growing in New York and San Francisco.",
			path: "/rebrand/about",
			imagePath: "/rebrand/og.png",
			robots: "noindex",
		}),
	component: About,
});
