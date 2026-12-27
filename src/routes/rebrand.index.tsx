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
				"A community of young, ambitious builders, operators, and founders in New York and San Francisco.",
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
