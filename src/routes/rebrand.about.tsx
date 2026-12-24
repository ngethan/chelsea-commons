import { createFileRoute } from "@tanstack/react-router";
import { About } from "../rebrand/About";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/rebrand/about")({
	head: () =>
		buildSeoTags({
			title: "Who we are - Chelsea Commons",
			description:
				"Founders, researchers, and engineers living together in Chelsea. A new cohort every season, at the center of a growing community across New York.",
			path: "/rebrand/about",
			imagePath: "/rebrand/og.png",
			robots: "noindex",
		}),
	component: About,
});
