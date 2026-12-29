import { ArrowUpRight } from "lucide-react";
import { FilmButton, type Look } from "./FilmButton";
import { FILMS, FilmHero, type FilmName, type Footage } from "./FilmHero";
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

/** What the footage's Creative Commons license asks for: maker, source, license, changes. */
function FilmCredit({ credit }: Footage) {
	if (!credit) return null;
	const link = {
		target: "_blank",
		rel: "noopener noreferrer",
		className: "underline underline-offset-2 hover:text-black",
	};
	return (
		<p className="mt-2 max-w-[26em] text-xs leading-normal text-black/60">
			Film:{" "}
			<a href={credit.href} {...link}>
				{credit.title}
			</a>{" "}
			by the Dronalist,{" "}
			<a href="https://creativecommons.org/licenses/by/3.0/" {...link}>
				CC&nbsp;BY&nbsp;3.0
			</a>
			. Edited: trimmed, looped and recolored.
		</p>
	);
}

/** Mockup only: the home page with film for its first screen. */
export function FilmHome({
	film,
	cool,
	drift,
	layout,
	look,
	mono,
}: {
	film: FilmName;
	/** The clip's cooler colors, if it has them. */
	cool: boolean;
	drift: boolean;
	layout: number;
	/** Leave out for the buttons the other layouts have. */
	look?: Look;
	/** The headline in a typewriter font. */
	mono: boolean;
}) {
	return (
		<div className={`relative ${LAYOUTS[layout].page ?? ""}`}>
			<Navbar
				className="on-film absolute top-0 inset-x-0 z-10 text-white"
				rsvp={
					LAYOUTS[layout].buttons && (
						<FilmButton
							rank="menu"
							look={look}
							href="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
						>
							RSVP
							{look && <ArrowUpRight size={14} strokeWidth={1.5} aria-hidden />}
						</FilmButton>
					)
				}
			/>
			<main>
				<FilmHero
					film={film}
					cool={cool}
					drift={drift}
					layout={layout}
					look={look}
					mono={mono}
				/>
				<Painting
					name="rise"
					className="mt-10 md:mt-[4vw] -mb-[7.5vw] min-[700px]:-mb-[3.5vw]"
				/>
				<Ring />
				<PastEvents />
			</main>
			<TwoCoastsFooter credit={<FilmCredit {...FILMS[film]} />} />
		</div>
	);
}
