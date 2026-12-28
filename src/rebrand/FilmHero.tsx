import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { PHONE } from "./phone";

/**
 * The footage to choose from. Each has four files in public/film, <name>-wide and
 * <name>-phone as .mp4 and .jpg. A .jpg has to be its video's own first frame, or
 * the start will jump.
 */
export const FILMS = {
	taxi: {
		alt: "A yellow taxi crossing a wet New York street at night",
		/** Whether the words sit above what happens in it, or below. */
		words: "low",
		/** How far down a tall crop the opening's small box looks. */
		focus: 0.08,
		/** Which part stays in view when the sides are cut off. */
		at: "50% 0",
	},
	bar: {
		alt: "A red neon bar sign in Brooklyn against a dusk sky",
		words: "high",
		focus: 0.7,
		at: "28% 0",
	},
} as const;
export type FilmName = keyof typeof FILMS;

/** The still is there from the start. The film loads after the page, over it. */
function Film({ name }: { name: FilmName }) {
	const video = useRef<HTMLVideoElement>(null);
	const [rolling, setRolling] = useState(false);
	const [paused, setPaused] = useState(false);
	const [seen, setSeen] = useState(false);
	const [held, setHeld] = useState(true);

	// The opening ends on this film, so it holds its first frame until then.
	useEffect(() => {
		const root = document.documentElement;
		const check = () =>
			setHeld(
				root.dataset.intro !== undefined &&
					root.dataset.filmOpens === undefined,
			);
		check();
		const observer = new MutationObserver(check);
		observer.observe(root, {
			attributeFilter: ["data-intro", "data-film-opens"],
		});
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		const film = video.current;
		if (!film) return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const load = () => {
			film.src = `/film/${name}-${matchMedia(PHONE).matches ? "phone" : "wide"}.mp4`;
		};
		if (document.readyState === "complete") load();
		else window.addEventListener("load", load, { once: true });
		const observer = new IntersectionObserver(([entry]) =>
			setSeen(entry.isIntersecting),
		);
		observer.observe(film);
		return () => {
			window.removeEventListener("load", load);
			observer.disconnect();
		};
	}, [name]);

	useEffect(() => {
		const film = video.current;
		if (!film) return;
		if (paused || held || !seen) return film.pause();
		// A phone saving power refuses. The still stays, and the button offers it.
		film.play().catch((error: DOMException) => {
			if (error.name === "NotAllowedError") setPaused(true);
		});
	}, [paused, held, seen]);

	return (
		<>
			<div
				data-film={FILMS[name].focus}
				className="absolute inset-0 overflow-hidden bg-[#0d0b14]"
			>
				<picture>
					<source media={PHONE} srcSet={`/film/${name}-phone.jpg`} />
					<img
						src={`/film/${name}-wide.jpg`}
						alt={FILMS[name].alt}
						fetchPriority="high"
						draggable={false}
						style={{ objectPosition: FILMS[name].at }}
						className="absolute inset-0 size-full object-cover"
					/>
				</picture>
				<video
					ref={video}
					muted
					loop
					playsInline
					disablePictureInPicture
					preload="auto"
					onPlaying={() => setRolling(true)}
					style={{ objectPosition: FILMS[name].at }}
					className={`absolute inset-0 size-full object-cover ${rolling ? "" : "opacity-0"}`}
				/>
			</div>
			<button
				data-words
				type="button"
				aria-label={paused ? "Play film" : "Pause film"}
				onClick={() => setPaused(!paused)}
				className="motion-reduce:hidden noscript:hidden! absolute z-2 right-1 md:right-7 bottom-[calc(var(--edge)+4.4rem)] md:bottom-[calc(var(--edge)+5.1rem)] grid size-11 place-items-center"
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

/** The first screen: the city on film, with the page's words and partners on it. */
export function FilmHero({ film }: { film: FilmName }) {
	const high = FILMS[film].words === "high";
	return (
		<section
			data-hero
			className="film-hero relative h-[calc(var(--stable-vh,100svh)+var(--edge))] min-h-[576px] overflow-clip text-white"
		>
			<Film key={film} name={film} />
			<div
				className={`relative flex h-[calc(100%-var(--edge))] flex-col ${high ? "justify-between pt-[5.5rem] md:pt-[max(6.5rem,13svh)]" : "justify-end"}`}
			>
				<div
					data-words
					className="px-4 md:px-10 pb-3 md:pb-[6svh] md:grid md:grid-cols-[1fr_minmax(17rem,27vw)] md:gap-10"
				>
					<h1
						className={`font-medium text-[min(15vw,11svh)] tracking-[-.045em] leading-[.94] -ml-[.05em] ${high ? "md:text-[min(8vw,13.5svh)]" : "md:text-[min(8.8vw,17svh)]"}`}
					>
						Ambition
						<br />
						loves company
					</h1>
					<p className="mt-5 md:mt-[.6vw] max-w-[24em] text-lg md:text-[clamp(1.125rem,1.65vw,2rem)] leading-[1.3] tracking-[-.015em] text-pretty">
						A summer community for exceptional interns, built around our hacker
						houses and startup events in New York and San Francisco.
					</p>
				</div>
				{/* On a short phone the sign reaches the label, so the label moves over. */}
				<div
					data-words
					className={
						high
							? "max-md:[@media(max-height:700px)]:[&_p]:text-right max-md:[@media(max-height:700px)]:[&_p]:pr-14"
							: undefined
					}
				>
					<LogoMarquee
						label="In partnership with"
						logos={PARTNERS}
						overlay
						white
					/>
				</div>
			</div>
		</section>
	);
}
