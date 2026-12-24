import { Outlet, createFileRoute } from "@tanstack/react-router";
import { InlineScript } from "../rebrand/InlineScript";
import { pickOpeningScript } from "../rebrand/opening/pick";
import rebrandCss from "../rebrand/rebrand.css?url";

/** The redesign, shared at /rebrand while the live pages stay as they are. */
export const Route = createFileRoute("/rebrand")({
	head: () => ({
		meta: [{ name: "theme-color", content: "#ffffff" }],
		links: [{ rel: "stylesheet", href: rebrandCss }],
	}),
	component: Rebrand,
});

function Rebrand() {
	return (
		<>
			{/* First in the document, so the opening is decided before first paint. */}
			<InlineScript code={pickOpeningScript} />
			<Outlet />
		</>
	);
}
