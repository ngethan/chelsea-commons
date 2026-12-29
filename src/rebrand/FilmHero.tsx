import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { InkButton } from "./RsvpButton";
import { LAYOUTS, type Layout } from "./film-layouts";
import { PHONE } from "./phone";

/**
 * The footage to choose from. Each has four files in public/film, <name>-wide and
 * <name>-phone as .mp4 and .jpg. A .jpg has to be its video's own first frame, or
 * the start will jump.
 */
export const FILMS = {
	statue: {
		alt: "The Statue of Liberty at dusk, with a sailboat crossing the harbor",
		/** How far down a tall crop the opening's small box looks. */
		focus: 0.62,
		/** Which part stays in view when the sides are cut off. */
		at: "50%",
		/** How much to darken it, evenly, for the words. */
		shade: 0,
	},
	skyline: {
		alt: "The Manhattan skyline at sunset from across the East River",
		focus: 0.62,
		at: "0%",
		shade: 0.1,
	},
} as const;
export type FilmName = keyof typeof FILMS;

/** The still is there from the start. The film loads after the page, over it. */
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

	const objectPosition = `${FILMS[name].at} ${layout.keep}`;
	return (
		<>
			<div
				data-film={FILMS[name].focus}
				className="absolute inset-0 overflow-hidden bg-[#0d0b14]"
			>
				<div
					className={`absolute inset-0 ${drift ? "film-drift" : ""}`}
					style={{ animationPlayState: paused || held ? "paused" : "running" }}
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
						muted
						loop
						playsInline
						disablePictureInPicture
						preload="auto"
						onPlaying={() => setRolling(true)}
						style={{ objectPosition }}
						className={`absolute inset-0 size-full object-cover ${rolling ? "" : "opacity-0"}`}
					/>
				</div>
				<div
					className="absolute inset-0 bg-black"
					style={{
						opacity: Math.max(FILMS[name].shade, layout.shade ?? 0),
					}}
				/>
			</div>
			<button
				data-words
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

/**
 * PLACEHOLDER: nobody has said where applications go yet. Until this is set, the
 * button does nothing here and is left out of production builds.
 */
const APPLY_URL: string | undefined = undefined;

function Buttons({ className }: { className: string }) {
	const label = "flex items-center gap-2.5";
	const icon = { size: 17, strokeWidth: 1.75, "aria-hidden": true };
	return (
		<div className={`on-film cta ${className}`}>
			{(APPLY_URL || import.meta.env.DEV) && (
				<InkButton
					href={APPLY_URL ?? "#apply-link-not-set"}
					onClick={APPLY_URL ? undefined : (e) => e.preventDefault()}
				>
					<span className={label}>
						Apply to house <ArrowRight {...icon} />
					</span>
				</InkButton>
			)}
			<InkButton href="mailto:hey@chelseacommons.co" className="quiet">
				<span className={label}>
					Contact <ArrowUpRight {...icon} />
				</span>
			</InkButton>
		</div>
	);
}

/** The first screen: the city on film, with the page's words and partners on it. */
export function FilmHero({
	film,
	drift,
	layout: number,
	mono,
}: {
	film: FilmName;
	drift: boolean;
	layout: number;
	mono: boolean;
}) {
	const layout = LAYOUTS[number];
	return (
		<section
			data-hero
			className={`film-hero relative h-[calc(var(--stable-vh,100svh)+var(--edge))] min-h-[576px] overflow-clip text-white ${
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
				<div
					data-words
					className={`${layout.words} ${mono ? "typewriter" : ""}`}
				>
					<h1 className={layout.h1}>
						<span className={layout.ambition}>Ambition</span>{" "}
						<span className={layout.company}>loves company</span>
					</h1>
					<p className={`text-pretty ${layout.intro}`}>
						A summer community for exceptional interns, built around our hacker
						houses and startup events in New&nbsp;York and San&nbsp;Francisco.
					</p>
					{layout.buttons && <Buttons className={layout.buttons} />}
				</div>
				<div data-words className="min-w-0">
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
