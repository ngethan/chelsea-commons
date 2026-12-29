import { FilmButton, type Look } from "./FilmButton";
import { FilmHero, type FilmName } from "./FilmHero";
import { Navbar } from "./Navbar";
import { Painting } from "./Painting";
import { PastEvents } from "./PastEvents";
import { PhotoDepth } from "./PhotoDepth";
import { PhotoOrbit } from "./PhotoOrbit";
import { TwoCoastsFooter } from "./TwoCoastsFooter";
import { LAYOUTS } from "./film-layouts";

/** The hero's ring of photos, moved down the page around a line of its own. */
function Ring() {
	return (
		<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip">
			<PhotoOrbit />
			<PhotoDepth />
			<h2 className="relative pointer-events-none select-none font-medium text-center text-[min(5.6vw,9svh)] phone:text-[min(7.8vw,4.8svh)] phone:top-[2.5%] tracking-[-.045em] leading-[.98]">
				We host <br className="hidden phone:inline" />
				dinners, <br className="phone:hidden" />
				mixers,
				<br className="hidden phone:inline" /> and events.
			</h2>
		</section>
	);
}

/** Mockup only: the home page with film for its first screen. */
export function FilmHome({
	film,
	drift,
	layout,
	mono,
	look,
}: {
	film: FilmName;
	drift: boolean;
	layout: number;
	/** Capitals and buttons in a typewriter font. */
	mono: boolean;
	look: Look;
}) {
	return (
		<div className="relative">
			<Navbar
				className="on-film absolute top-0 inset-x-0 z-10 text-white"
				rsvp={
					LAYOUTS[layout].buttons && (
						<FilmButton
							look={look}
							rank="menu"
							href="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
						>
							RSVP
						</FilmButton>
					)
				}
			/>
			<main>
				<FilmHero
					film={film}
					drift={drift}
					layout={layout}
					mono={mono}
					look={look}
				/>
				<Painting
					name="rise"
					className="mt-10 md:mt-[4vw] -mb-[7.5vw] min-[700px]:-mb-[3.5vw]"
				/>
				<Ring />
				<PastEvents />
			</main>
			<TwoCoastsFooter />
		</div>
	);
}
