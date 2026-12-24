import { createFileRoute } from "@tanstack/react-router";
import { Events } from "../rebrand/Events";
import { buildSeoTags } from "../site-config";

export const Route = createFileRoute("/rebrand/events")({
	head: () =>
		buildSeoTags({
			title: "Events - Chelsea Commons",
			description: "Dinners, mixers, and events hosted by Chelsea Commons.",
			path: "/rebrand/events",
			imagePath: "/rebrand/og.png",
			robots: "noindex",
		}),
	component: Events,
});
