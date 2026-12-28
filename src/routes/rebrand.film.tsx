import { createFileRoute } from "@tanstack/react-router";
import { FILMS, type FilmName } from "../rebrand/FilmHero";
import { FilmHome } from "../rebrand/FilmHome";
import { InlineScript } from "../rebrand/InlineScript";
import { pickOpeningScript } from "../rebrand/opening/pick";

/** Mockup, not linked from anywhere. ?clip= picks the footage. */
export const Route = createFileRoute("/rebrand/film")({
	validateSearch: (search): { clip?: FilmName } =>
		typeof search.clip === "string" && search.clip in FILMS
			? { clip: search.clip as FilmName }
			: {},
	head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
	component: Page,
});

function Page() {
	const { clip = "taxi" } = Route.useSearch();
	return (
		<>
			<InlineScript code={pickOpeningScript} />
			<FilmHome film={clip} />
		</>
	);
}
