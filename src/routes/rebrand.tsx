import { Outlet, createFileRoute } from "@tanstack/react-router";
import rebrandCss from "../rebrand/rebrand.css?url";

/** The redesign, shared at /rebrand while the live pages stay as they are. */
export const Route = createFileRoute("/rebrand")({
	head: () => ({
		meta: [{ name: "theme-color", content: "#ffffff" }],
		links: [{ rel: "stylesheet", href: rebrandCss }],
	}),
	component: Outlet,
});
