import { Outlet, createFileRoute } from "@tanstack/react-router";
import { InlineScript } from "../rebrand/InlineScript";
import { useKeepEarlyScroll } from "../rebrand/keep-early-scroll";
import rebrandCss from "../rebrand/rebrand.css?url";
import { revealScript } from "../rebrand/reveal";

/** The redesign, shared at /rebrand while the live pages stay as they are. */
export const Route = createFileRoute("/rebrand")({
	head: () => ({
		meta: [{ name: "theme-color", content: "#ffffff" }],
		links: [{ rel: "stylesheet", href: rebrandCss }],
	}),
	component: Rebrand,
});

function Rebrand() {
	useKeepEarlyScroll();
	return (
		<>
			<InlineScript code={revealScript} />
			<Outlet />
		</>
	);
}
