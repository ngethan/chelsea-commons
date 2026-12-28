import { createFileRoute } from "@tanstack/react-router";
import { Home } from "../rebrand/Home";
import { InlineScript } from "../rebrand/InlineScript";
import { pickOpeningScript } from "../rebrand/opening/pick";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/rebrand/")({
	head: () =>
		buildSeoTags({
			title: "Chelsea Commons",
			description:
				"A summer community for exceptional interns, built around our hacker houses and startup events in New York and San Francisco.",
			path: "/rebrand",
			imagePath: "/rebrand/og.png",
			robots: "noindex",
		}),
	component: () => (
		<>
			{/* Before the page, so the opening is decided before first paint. */}
			<InlineScript code={pickOpeningScript} />
			<Home />
		</>
	),
});
