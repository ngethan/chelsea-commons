import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FilmButton, type Look } from "./FilmButton";
import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { LAYOUTS, type Layout } from "./film-layouts";
import { PHONE } from "./phone";

/** The longest the still waits for the film to be ready to play through. */
const PATIENCE = 5000;
const MOTION = "(prefers-reduced-motion: no-preference)";

/**
 * The footage to choose from. Each has four files in public/film, <name>-wide and
 * <name>-phone as .mp4 and .jpg. A .jpg has to be its video's own first frame, or
 * the start will jump. That goes for its color too: a video with no color tag, or a
 * still made by a tool that guesses, comes out in another tint.
 */
export const FILMS = {
	statue: {
		alt: "The Statue of Liberty at dusk, with a sailboat crossing the harbor",
		/** Which part stays in view when the sides are cut off. */
		at: "50%",
		/** How much to darken it, evenly, for the words. */
		shade: 0,
	},
	skyline: {
		alt: "The Manhattan skyline at sunset from across the East River",
		at: "0%",
		shade: 0.1,
	},
} as const;
export type FilmName = keyof typeof FILMS;

/**
 * The still shows first. The film lies over it, and starts by itself as soon as
 * enough has arrived, before the page's scripts have.
 */
function Film({
	name,
	drift,
	layout,
}: {
	name: FilmName;
	drift: boolean;
	layout: Layout;
}) {
	const video = useRef<HTMLVideoElement>(null);
	const [paused, setPaused] = useState(false);
	const [seen, setSeen] = useState(true);

	useEffect(() => {
		const film = video.current;
		if (!film) return;
		const observer = new IntersectionObserver(([entry]) =>
			setSeen(entry.isIntersecting),
		);
		observer.observe(film);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const film = video.current;
		if (!film) return;
		if (paused || !seen) return film.pause();
		// A phone saving power refuses. The still stays, and the button offers it.
		const play = () =>
			film.play().catch((error: DOMException) => {
				if (error.name === "NotAllowedError") setPaused(true);
			});
		if (film.currentTime > 0 || film.readyState === film.HAVE_ENOUGH_DATA) {
			play();
			return;
		}
		// Asked any sooner, it would start on its first scrap of data and stutter.
		film.addEventListener("canplaythrough", play, { once: true });
		const late = setTimeout(play, PATIENCE);
		return () => {
			film.removeEventListener("canplaythrough", play);
			clearTimeout(late);
		};
	}, [paused, seen]);

	const objectPosition = `${FILMS[name].at} ${layout.keep}`;
	return (
		<>
			<div className="absolute inset-0 overflow-hidden bg-[#0d0b14]">
				<div
					className={`absolute inset-0 ${drift ? "film-drift" : ""}`}
					style={{ animationPlayState: paused ? "paused" : "running" }}
				>
					<picture>
						<source media={PHONE} srcSet={`/film/${name}-phone.jpg`} />
						<img
							src={`/film/${name}-wide.jpg`}
							alt={FILMS[name].alt}
							fetchPriority="high"
							draggable={false}
							style={{ objectPosition }}
							className="absolute inset-0 size-full object-cover"
						/>
					</picture>
					<video
						ref={video}
						autoPlay
						muted
						loop
						playsInline
						disablePictureInPicture
						preload="auto"
						style={{ objectPosition }}
						className="noscript:hidden absolute inset-0 size-full object-cover"
					>
						{/* With reduced motion neither matches, so nothing is downloaded. */}
						<source
							media={`${PHONE} and ${MOTION}`}
							src={`/film/${name}-phone.mp4`}
						/>
						<source media={MOTION} src={`/film/${name}-wide.mp4`} />
					</video>
				</div>
				<div
					className="absolute inset-0 bg-black"
					style={{
						opacity: Math.max(FILMS[name].shade, layout.shade ?? 0),
					}}
				/>
			</div>
			<button
				type="button"
				aria-label={paused ? "Play film" : "Pause film"}
				onClick={() => setPaused(!paused)}
				className={`motion-reduce:hidden noscript:hidden! absolute z-2 grid size-11 place-items-center ${layout.pause}`}
			>
				{paused ? (
					<Play size={13} fill="currentColor" strokeWidth={0} />
				) : (
					<Pause size={13} fill="currentColor" strokeWidth={0} />
				)}
			</button>
		</>
	);
}

/** Applications open in January. Until then this is the Who we are page. */
const APPLY_URL = "/rebrand/about";

function Buttons({ look, className }: { look: Look; className: string }) {
	const icon = { size: 18, strokeWidth: 1.75, "aria-hidden": true };
	return (
		<div data-look={look} className={`film-buttons ${className}`}>
			<FilmButton look={look} rank="main" href={APPLY_URL}>
				Apply to house <ArrowRight {...icon} />
			</FilmButton>
			<FilmButton look={look} rank="side" href="mailto:hey@chelseacommons.co">
				Contact <ArrowUpRight {...icon} />
			</FilmButton>
		</div>
	);
}

/** The first screen: the city on film, with the page's words and partners on it. */
export function FilmHero({
	film,
	drift,
	layout: number,
	mono,
	look,
}: {
	film: FilmName;
	drift: boolean;
	layout: number;
	mono: boolean;
	look: Look;
}) {
	const layout = LAYOUTS[number];
	return (
		<section
			className={`on-film film-hero relative h-[calc(var(--stable-vh,100svh)+var(--edge))] min-h-[576px] overflow-clip text-white ${
				// Words at the bottom would be below the fold of a phone on its side.
				layout.keep === "bottom"
					? "[@media(max-height:500px)]:min-h-[360px]"
					: ""
			}`}
		>
			<Film key={film} name={film} drift={drift} layout={layout} />
			<div
				className={`relative flex flex-col h-[calc(100%-var(--edge))] ${layout.box}`}
			>
				<div className={`${layout.words} ${mono ? "typewriter" : ""}`}>
					<h1 className={layout.h1}>
						<span className={layout.ambition}>Ambition</span>{" "}
						<span className={layout.company}>loves company</span>
					</h1>
					<p className={`text-pretty ${layout.intro}`}>
						A summer community for exceptional interns, built around our hacker
						houses and startup events in New&nbsp;York and San&nbsp;Francisco.
					</p>
					{layout.buttons && <Buttons look={look} className={layout.buttons} />}
				</div>
				<div className="min-w-0">
					<LogoMarquee
						label="In partnership with"
						logos={PARTNERS}
						overlay
						white
						className={layout.logos}
					/>
				</div>
			</div>
		</section>
	);
}
