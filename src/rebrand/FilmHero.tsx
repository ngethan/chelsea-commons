import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FilmButton } from "./FilmButton";
import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { PHONE } from "./phone";

/** The longest the still waits for the film to be ready to play through. */
const PATIENCE = 5000;
const MOTION = "(prefers-reduced-motion: no-preference)";

/**
 * To swap the film, change `name`, and what goes with it. Its files in public/film
 * are <name>-wide and <name>-phone, each as .mp4 and .jpg. A .jpg has to be its
 * video's own first frame, or the start will jump. That goes for its color too: a
 * video with no color tag comes out in another tint.
 */
export const FILM = {
	name: "orbit",
	alt: "Circling the Statue of Liberty at sunset, with boats on the harbor behind it",
	/** What stays in view when the sides are cut off: here up to the Statue's far side. */
	at: "[--at:min(0px,100cqw-146cqh)] phone:[--at:50%]",
	/** An even black over it, for the words. */
	shade: "opacity-21",
	/** Its license asks for this on the page. */
	credit: {
		title: "Statue of Liberty 4k Drone",
		maker: "the Dronalist",
		href: "https://commons.wikimedia.org/wiki/File:Statue_Of_Liberty_4k_Drone.webm",
	},
};

/**
 * The still shows first. The film lies over it, and starts by itself as soon as
 * enough has arrived, before the page's scripts have.
 */
function Film() {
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

	const file = `/film/${FILM.name}`;
	const picture =
		"absolute inset-0 size-full object-cover object-[var(--at)_0] phone:object-[var(--at)_100%]";
	return (
		<>
			<div className="absolute inset-0 overflow-hidden bg-[#0d0b14] [container-type:size]">
				<div className={`absolute inset-0 ${FILM.at}`}>
					<picture>
						<source media={PHONE} srcSet={`${file}-phone.jpg`} />
						<img
							src={`${file}-wide.jpg`}
							alt={FILM.alt}
							fetchPriority="high"
							draggable={false}
							className={picture}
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
						className={`noscript:hidden ${picture}`}
					>
						{/* With reduced motion neither matches, so nothing is downloaded. */}
						<source
							media={`${PHONE} and ${MOTION}`}
							src={`${file}-phone.mp4`}
						/>
						<source media={MOTION} src={`${file}-wide.mp4`} />
					</video>
				</div>
				<div className={`absolute inset-0 bg-black ${FILM.shade}`} />
			</div>
			<button
				type="button"
				aria-label={paused ? "Play film" : "Pause film"}
				onClick={() => setPaused(!paused)}
				className="motion-reduce:hidden noscript:hidden! absolute z-2 grid size-11 place-items-center right-1 md:right-7 bottom-[calc(var(--edge)+4.4rem)] md:bottom-[calc(var(--edge)+.6rem)] phone:bottom-[calc(var(--edge)+2.2rem)]"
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

/** The first screen: the city on film, with the page's words and partners on it. */
export function FilmHero() {
	const icon = { size: "1em", strokeWidth: 1.5, "aria-hidden": true };
	return (
		// On a phone held sideways, 576px would put the words below the fold.
		<section className="on-film film-hero relative h-[calc(var(--stable-vh,100svh)+var(--edge))] min-h-[576px] [@media(max-height:500px)]:min-h-[360px] overflow-clip text-white">
			<Film />
			<div className="relative flex flex-col h-[calc(100%-var(--edge))] pt-[5.25rem] md:pt-[max(7rem,18svh)] [@media(max-height:500px)]:pt-[4.75rem]">
				<div className="flex flex-1 flex-col px-4 md:px-10 pb-2 md:pb-[2.2svh]">
					<h1 className="uppercase font-medium text-base md:text-[clamp(1rem,1.5vw,1.75rem)] tracking-[.05em] leading-none phone:leading-[1.2]">
						<span className="phone:block">Ambition</span> loves company
					</h1>
					<p className="mt-auto max-w-[20.5em] md:max-w-[17em] text-balance! font-medium text-[min(6.9vw,4svh)] md:text-[min(max(3.1vw,2rem),6svh)] leading-[1.1] tracking-[-.035em]">
						A summer community for exceptional interns, built around our hacker
						houses and startup events in New&nbsp;York and San&nbsp;Francisco.
					</p>
					<div className="flex gap-3 mt-5 md:mt-[3.4svh]">
						<FilmButton rank="main" href={APPLY_URL}>
							Apply to house <ArrowRight {...icon} />
						</FilmButton>
						<FilmButton rank="side" href="mailto:hey@chelseacommons.co">
							Contact <ArrowUpRight {...icon} />
						</FilmButton>
					</div>
				</div>
				{/* One thin line. On desktop its label is at the start, and its ends fade. */}
				<LogoMarquee
					label="In partnership with"
					logos={PARTNERS}
					overlay
					white
					className="min-w-0 phone:py-4 phone:[&_p]:mb-3 phone:[&_img]:h-5 md:flex md:items-center md:py-4! md:pr-20 md:[&_p]:mb-0 md:[&_p]:shrink-0 md:[&_img]:h-6 md:[&_p+div]:[mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]"
				/>
			</div>
		</section>
	);
}
