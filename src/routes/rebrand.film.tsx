import { createFileRoute } from "@tanstack/react-router";
import { LOOKS, type Look } from "../rebrand/FilmButton";
import { FILMS, type FilmName } from "../rebrand/FilmHero";
import { FilmHome } from "../rebrand/FilmHome";
import { LAYOUTS } from "../rebrand/film-layouts";

/**
 * Mockup, not linked from anywhere. ?clip= picks the footage,
 * ?layout= where the words go, ?caps=mono sets the small capitals of 5 and 6 in
 * a typewriter font, ?buttons= how their buttons look, and ?drift=off stops the slow push-in.
 */
export const Route = createFileRoute("/rebrand/film")({
	validateSearch: (
		search,
	): {
		clip?: FilmName;
		drift?: "off";
		layout?: number;
		caps?: "mono";
		buttons?: Look;
	} => ({
		...(typeof search.clip === "string" &&
			search.clip in FILMS && { clip: search.clip as FilmName }),
		...(search.drift === "off" && { drift: "off" }),
		...(typeof search.layout === "number" &&
			LAYOUTS[search.layout] && { layout: search.layout }),
		...(search.caps === "mono" && { caps: "mono" }),
		...(LOOKS.includes(search.buttons as Look) && {
			buttons: search.buttons as Look,
		}),
	}),
	head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
	component: Page,
});

function Page() {
	const {
		clip = "skyline",
		drift,
		layout = 0,
		caps,
		buttons = "a",
	} = Route.useSearch();
	return (
		<FilmHome
			film={clip}
			drift={drift !== "off"}
			layout={layout}
			mono={caps === "mono"}
			look={buttons}
		/>
	);
}
