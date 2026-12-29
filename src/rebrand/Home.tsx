import { FilmButton } from "./FilmButton";
import { FILM, FilmHero } from "./FilmHero";
import { Navbar } from "./Navbar";
import { Painting } from "./Painting";
import { PastEvents } from "./PastEvents";
import { PhotoDepth } from "./PhotoDepth";
import { PhotoOrbit } from "./PhotoOrbit";
import { TwoCoastsFooter } from "./TwoCoastsFooter";

/** Photos in a ring around a line of text. On a phone they float out from it. */
function Ring() {
	return (
		<section className="relative grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip phone:overflow-y-visible phone:mb-[15vw]">
			{/* The margin is for the photos that float out below on a phone. */}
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

/** What the film's Creative Commons license asks for: maker, source, license, changes. */
function FilmCredit() {
	const link = {
		target: "_blank",
		rel: "noopener noreferrer",
		className: "underline underline-offset-2 hover:text-black",
	};
	return (
		<p className="mt-2 max-w-[26em] text-xs leading-normal text-black/60">
			Film:{" "}
			<a href={FILM.credit.href} {...link}>
				{FILM.credit.title}
			</a>{" "}
			by {FILM.credit.maker},{" "}
			<a href="https://creativecommons.org/licenses/by/3.0/" {...link}>
				CC&nbsp;BY&nbsp;3.0
			</a>
			. Edited: trimmed, looped and recolored.
		</p>
	);
}

export function Home() {
	return (
		<div className="relative">
			<Navbar
				className="on-film absolute top-0 inset-x-0 z-10 text-white"
				rsvp={
					<FilmButton
						rank="menu"
						href="/rsvp"
						target="_blank"
						rel="noopener noreferrer"
					>
						RSVP
					</FilmButton>
				}
			/>
			<main>
				<FilmHero />
				{/* The bottom margins take up the bare paper under its brushed edge. */}
				<Painting
					name="rise"
					className="mt-10 md:mt-[4vw] -mb-[7.5vw] min-[700px]:-mb-[3.5vw]"
				/>
				<Ring />
				<PastEvents />
			</main>
			<TwoCoastsFooter credit={<FilmCredit />} />
		</div>
	);
}
