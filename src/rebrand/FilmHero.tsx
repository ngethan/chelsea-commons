import { ArrowRight, ArrowUpRight, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FilmButton, type Look } from "./FilmButton";
import { LogoMarquee, PARTNERS } from "./LogoMarquee";
import { LAYOUTS, type Layout } from "./film-layouts";
import { PHONE } from "./phone";

/** The longest the still waits for the film to be ready to play through. */
const PATIENCE = 5000;
const MOTION = "(prefers-reduced-motion: no-preference)";

export type Footage = {
	alt: string;
	/** Sets --at, which part stays in view when the sides are cut off. */
	at: string;
	/** Sets the opacity of an even black over it, for the words. */
	shade: string;
	/**
	 * The camera moves by itself: the page adds no push-in, and no darkening of the
	 * layout's own.
	 */
	moving?: true;
	/** Its license asks for this on the page. */
	credit?: { title: string; href: string };
};

/**
 * The footage to choose from. Each has four files in public/film, <name>-wide and
 * <name>-phone as .mp4 and .jpg (and the same again for <name>-cool, if it has one). A .jpg has to be its video's own first frame, or
 * the start will jump. That goes for its color too: a video with no color tag, or a
 * still made by a tool that guesses, comes out in another tint.
 */
export const FILMS = {
	orbit: {
		alt: "Circling the Statue of Liberty at sunset, with boats on the harbor behind it",
		// Up to the Statue's far side, which is 82% of the way across.
		at: "[--at:min(0px,100cqw-146cqh)] phone:[--at:50%]",
		shade: "opacity-21",
		moving: true,
		credit: {
			title: "Statue of Liberty 4k Drone",
			href: "https://commons.wikimedia.org/wiki/File:Statue_Of_Liberty_4k_Drone.webm",
		},
	},
	downtown: {
		alt: "Gliding past the towers of downtown Manhattan on a hazy morning",
		at: "[--at:50%]",
		shade: "opacity-47",
		moving: true,
		credit: {
			title: "Aerial views of Downtown Manhattan",
			href: "https://commons.wikimedia.org/wiki/File:Aerial_views_of_Downtown_Manhattan,_New_York_City,_USA_in_the_morning_including_Freedom_Tower,_One_World_Trade,_Manhattan_Skyline.webm",
		},
	},
	statue: {
		alt: "The Statue of Liberty at dusk, with a sailboat crossing the harbor",
		at: "[--at:50%]",
		shade: "opacity-0",
	},
	skyline: {
		alt: "The Manhattan skyline at sunset from across the East River",
		at: "[--at:0%]",
		shade: "opacity-10",
	},
} satisfies Record<string, Footage>;
export type FilmName = keyof typeof FILMS;

/**
 * The still shows first. The film lies over it, and starts by itself as soon as
 * enough has arrived, before the page's scripts have.
 */
function Film({
	name,
	cool,
	drift,
	layout,
}: {
	name: FilmName;
	cool: boolean;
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

	const { alt, at, shade, moving }: Footage = FILMS[name];
	const file = `/film/${name}${cool && moving ? "-cool" : ""}`;
	const objectPosition = `var(--at) ${layout.keep}`;
	return (
		<>
			<div className="absolute inset-0 overflow-hidden bg-[#0d0b14] [container-type:size]">
				<div
					className={`absolute inset-0 ${layout.at ?? at} ${drift && !moving ? "film-drift" : ""}`}
					style={{ animationPlayState: paused ? "paused" : "running" }}
				>
					<picture>
						<source media={PHONE} srcSet={`${file}-phone.jpg`} />
						<img
							src={`${file}-wide.jpg`}
							alt={alt}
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
							src={`${file}-phone.mp4`}
						/>
						<source media={MOTION} src={`${file}-wide.mp4`} />
					</video>
				</div>
				<div
					className={`absolute inset-0 bg-black ${shade}`}
					style={moving ? undefined : { opacity: layout.shade }}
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

function Buttons({
	className,
	plainContact,
	look,
}: {
	className: string;
	plainContact?: boolean;
	look?: Look;
}) {
	const icon = look
		? { size: "1em", strokeWidth: 1.5, "aria-hidden": true }
		: { size: 18, strokeWidth: 1.75, "aria-hidden": true };
	return (
		<div className={`film-buttons ${className}`}>
			<FilmButton rank="main" look={look} href={APPLY_URL}>
				Apply to house <ArrowRight {...icon} />
			</FilmButton>
			<FilmButton
				rank={plainContact ? "plain" : "side"}
				look={look}
				href="mailto:hey@chelseacommons.co"
			>
				Contact <ArrowUpRight {...icon} />
			</FilmButton>
		</div>
	);
}

/** The first screen: the city on film, with the page's words and partners on it. */
export function FilmHero({
	film,
	cool,
	drift,
	layout: number,
	look,
	mono,
}: {
	film: FilmName;
	cool: boolean;
	drift: boolean;
	layout: number;
	look?: Look;
	mono: boolean;
}) {
	const layout = LAYOUTS[number];
	return (
		<section
			className={`on-film film-hero relative h-[calc(var(--stable-vh,100svh)+var(--edge))] min-h-[576px] overflow-clip text-white ${
				// Words at the bottom would be below the fold of a phone on its side.
				layout.keep === "bottom" || layout.group
					? "[@media(max-height:500px)]:min-h-[360px]"
					: ""
			}`}
		>
			<Film
				key={`${film}${cool}`}
				name={film}
				cool={cool}
				drift={drift}
				layout={layout}
			/>
			<div
				className={`relative flex flex-col h-[calc(100%-var(--edge))] ${layout.box}`}
			>
				<div className={layout.group ?? "contents"}>
					<div className={`${layout.words} ${mono ? "typewriter" : ""}`}>
						<h1 className={layout.h1}>
							<span className={layout.ambition}>Ambition</span>{" "}
							<span className={layout.company}>loves company</span>
						</h1>
						<p className={`text-pretty ${layout.intro}`}>
							A summer community for exceptional interns, built around our
							hacker houses and startup events in New&nbsp;York and
							San&nbsp;Francisco.
						</p>
						{layout.buttons && (
							<Buttons
								className={layout.buttons}
								plainContact={layout.plainContact}
								look={look}
							/>
						)}
					</div>
					<div className="min-w-0">
						<LogoMarquee
							label="In partnership with"
							logos={PARTNERS}
							overlay
							white
							still={layout.still}
							className={layout.logos}
						/>
					</div>
				</div>
			</div>
		</section>
	);
}
