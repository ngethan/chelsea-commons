import { Pause, Play } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { BLANK, PHONE } from "./phone";

/** Seconds a photo takes from beside the words to the edge. */
const JOURNEY = 40;
/** How wide a square one is when it sets out, in % of the screen's width. */
export const FAR = 8.6;

type Place = {
	/** WebP in public/orbit/phone, always the whole photo. */
	id: number;
	alt: string;
	/** Width / height. */
	ratio: number;
	/** How wide it gets, in % of the screen's width. */
	wide: number;
	/**
	 * Where its middle goes, from the middle of the words. It sets out just clear
	 * of them, in ems of the headline, and is gone by `to`, in % of the screen.
	 */
	from: [x: number, y: number];
	to: [x: number, y: number];
};
/**
 * Far to near. They are evenly spread along the journey, and take turns going
 * up, down and to the sides, so there is always one above, below and beside the
 * words. The paths were searched for as a set: moving one can put it behind a
 * letter, the header or another photo at some other moment.
 */
export const PLACES: Place[] = [
	{
		id: 16,
		alt: "Rooftop mixer",
		ratio: 0.978,
		wide: 26,
		from: [0.83, -2.43],
		to: [-0.1, -31],
	},
	{
		id: 32,
		alt: "Builders Cup",
		ratio: 1.5,
		wide: 42,
		from: [2.15, 2.6],
		to: [13.3, 47.8],
	},
	{
		id: 5,
		alt: "Friends at dinner",
		ratio: 0.976,
		wide: 26,
		from: [2.97, 0.05],
		to: [43.5, 16.8],
	},
	{
		id: 34,
		alt: "By the Statue of Liberty",
		ratio: 1.5,
		wide: 40,
		from: [-0.56, -1.95],
		to: [-26.2, -31.5],
	},
	{
		id: 28,
		alt: "Stripe dinner",
		ratio: 1.5,
		wide: 40,
		from: [-2.98, 1.03],
		to: [-39.2, 25.2],
	},
	{
		id: 33,
		alt: "Rooftop social",
		ratio: 1.49,
		wide: 42,
		from: [2.21, -2.33],
		to: [38.9, -31.2],
	},
	{
		id: 15,
		alt: "Friends on the rooftop",
		ratio: 0.99,
		wide: 34.5,
		from: [-0.2, 2.21],
		to: [9.2, 45.1],
	},
	{
		id: 19,
		alt: "Builders Cup team",
		ratio: 0.96,
		wide: 27,
		from: [-3.2, -1.56],
		to: [-36.9, -1.6],
	},
];

/** A photo that is late fades in, and one that fails never shows. */
function fadeIn(img: HTMLImageElement | null) {
	if (!img || (img.complete && img.naturalWidth)) return;
	img.style.opacity = "0";
	img.onload = () => {
		img.style.opacity = "";
		img.animate({ opacity: [0, 1] }, 600);
	};
}

/**
 * The hero's photos on a phone. Each floats out from the words, growing as it
 * comes nearer, and fades before the edge. rebrand.css has the move.
 */
export function PhotoDepth() {
	const scene = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	// It stands still until the button that stops it works.
	const [seen, setSeen] = useState<boolean>();
	useEffect(() => {
		if (!scene.current) return;
		let inView = false;
		const update = () => setSeen(inView && !document.hidden);
		const observer = new IntersectionObserver(([entry]) => {
			inView = entry.isIntersecting;
			update();
		});
		observer.observe(scene.current);
		document.addEventListener("visibilitychange", update);
		return () => {
			observer.disconnect();
			document.removeEventListener("visibilitychange", update);
		};
	}, []);
	return (
		<>
			<div
				ref={scene}
				data-depth-scene
				data-depth={
					seen === undefined ? undefined : seen && !paused ? "moving" : "paused"
				}
				className="hidden phone:block absolute inset-0 [container-type:size] isolate pointer-events-none select-none"
			>
				{PLACES.map(({ id, alt, ratio, wide, from, to }, n) => (
					<div
						key={id}
						className="absolute left-1/2 top-[52.5%]"
						style={
							{
								"--w": `calc(${wide} * var(--unit))`,
								"--h": `calc(var(--w) / ${ratio})`,
								"--from": `calc(${from[0]} * var(--em)) calc(${from[1]} * var(--em))`,
								"--to": `${to[0]}cqw ${to[1]}cqh`,
								"--small": (FAR * Math.sqrt(ratio)) / wide,
								width: "var(--w)",
								height: "var(--h)",
								margin: "calc(var(--h) / -2) 0 0 calc(var(--w) / -2)",
								animationDuration: `${JOURNEY}s`,
								animationDelay: `${(-JOURNEY * (n + 1)) / PLACES.length}s`,
							} as CSSProperties
						}
					>
						<picture
							data-photo={id}
							className="absolute inset-0 overflow-hidden rounded-[8px]"
						>
							<source media={PHONE} srcSet={`/orbit/phone/${id}.webp`} />
							<img
								ref={fadeIn}
								draggable={false}
								src={BLANK}
								alt={alt}
								className="absolute inset-0 size-full"
							/>
						</picture>
					</div>
				))}
			</div>
			<button
				type="button"
				aria-label={paused ? "Play photo motion" : "Pause photo motion"}
				onClick={() => setPaused(!paused)}
				className="depth-pause hidden phone:motion-safe:grid noscript:hidden! absolute z-1 bottom-1 right-1 size-11 place-items-center text-neutral-500"
			>
				{paused ? (
					<Play size={12} fill="currentColor" strokeWidth={0} />
				) : (
					<Pause size={12} fill="currentColor" strokeWidth={0} />
				)}
			</button>
		</>
	);
}
