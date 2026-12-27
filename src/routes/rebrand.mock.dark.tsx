import { createFileRoute } from "@tanstack/react-router";
import { DarkHome } from "../rebrand/mock/DarkHome";

/** Mockup of the home page at night. Don't merge this route. */
export const Route = createFileRoute("/rebrand/mock/dark")({
	head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
	component: DarkHome,
});
