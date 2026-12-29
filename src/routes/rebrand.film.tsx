import { createFileRoute } from "@tanstack/react-router";
import { LOOKS, type Look } from "../rebrand/FilmButton";
import { FILMS, type FilmName } from "../rebrand/FilmHero";
import { FilmHome } from "../rebrand/FilmHome";
import { LAYOUTS } from "../rebrand/film-layouts";

/**
 * Mockup, not linked from anywhere. ?clip= picks the footage,
 * ?color=cool its cooler colors (orbit and downtown),
 * ?layout= where the words go, ?buttons= the button style on layout 6, ?caps=mono sets the small capitals of 5 and 6 in
 * a typewriter font, and ?drift=off stops the slow push-in.
 */
export const Route = createFileRoute("/rebrand/film")({
	validateSearch: (
		search,
	): {
		clip?: FilmName;
		color?: "cool";
		drift?: "off";
		layout?: number;
		buttons?: Look;
		caps?: "mono";
	} => ({
		...(typeof search.clip === "string" &&
			search.clip in FILMS && { clip: search.clip as FilmName }),
		...(search.color === "cool" && { color: "cool" }),
		...(search.drift === "off" && { drift: "off" }),
		...(typeof search.layout === "number" &&
			LAYOUTS[search.layout] && { layout: search.layout }),
		...(LOOKS.includes(search.buttons as Look) && {
			buttons: search.buttons as Look,
		}),
		...(search.caps === "mono" && { caps: "mono" }),
	}),
	head: () => ({ meta: [{ name: "robots", content: "noindex" }] }),
	component: Page,
});

function Page() {
	const {
		clip = "orbit",
		color,
		drift,
		layout = 6,
		buttons = 3,
		caps,
	} = Route.useSearch();
	return (
		<FilmHome
			film={clip}
			cool={color === "cool"}
			drift={drift !== "off"}
			layout={layout}
			look={layout === 6 ? buttons : undefined}
			mono={caps === "mono"}
		/>
	);
}
