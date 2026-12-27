import { cn } from "@/lib/utils";
import { Pause, Play } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { BLANK, PHONE } from "./phone";

/** How near each level is: how much of the camera's move a photo takes. */
const NEAR = { near: 1, mid: 0.44, far: 0.2 };
const CORNER = {
	near: "rounded-[7px]",
	mid: "rounded-[5px]",
	far: "rounded-[3px]",
};

type Place = {
	/** WebP in public/orbit/phone, already cropped to its shape. */
	id: number;
	alt: string;
	level: keyof typeof NEAR;
	/** Across: 0 touches the left edge, 1 the right, and past them runs off. */
	x: number;
	/** Down: its middle, as a share of the space under the header. */
	y: number;
	/** Width as a share of the screen's, and width / height. */
	wide: number;
	ratio: number;
};
/** Far to near, which is also the order they arrive in. */
const PLACES: Place[] = [
	{
		id: 34,
		alt: "By the Statue of Liberty",
		level: "far",
		x: 0.95,
		y: 0.41,
		wide: 11.5,
		ratio: 0.85,
	},
	{
		id: 2,
		alt: "Dinner by candlelight",
		level: "far",
		x: 0.63,
		y: 0.69,
		wide: 12,
		ratio: 1.1,
	},
	{
		id: 7,
		alt: "Talking across the table",
		level: "mid",
		// The rooftop only reaches its edge: a man's head is just inside.
		x: 0.11,
		y: 0.23,
		wide: 24,
		ratio: 1.05,
	},
	{
		id: 5,
		alt: "Friends at dinner",
		level: "mid",
		x: 0.92,
		y: 0.83,
		wide: 25,
		ratio: 1.4,
	},
	{
		id: 19,
		alt: "Builders Cup team",
		level: "near",
		x: -0.025,
		y: 0.755,
		wide: 41,
		ratio: 1.55,
	},
	{
		id: 15,
		alt: "Friends on the rooftop",
		level: "near",
		x: 0.74,
		y: 0.125,
		wide: 54,
		ratio: 1.62,
	},
];

/**
 * The hero's photos on a phone, scattered at three depths. A camera eases from
 * side to side, so the near ones move more. rebrand.css has the move.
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
				data-depth={
					seen === undefined ? undefined : seen && !paused ? "moving" : "paused"
				}
				className="hidden phone:block absolute inset-x-0 top-[76px] bottom-0 [container-type:size] isolate pointer-events-none select-none"
			>
				{PLACES.map(({ id, alt, level, x, y, wide, ratio }) => (
					<div
						key={id}
						data-photo={id}
						className={cn(
							"absolute overflow-hidden",
							CORNER[level],
							level === "far" && "opacity-85",
						)}
						style={
							{
								"--near": NEAR[level],
								"--w": `calc(${wide} * min(1cqw, 0.79cqh))`,
								width: "var(--w)",
								aspectRatio: ratio,
								left: `calc(${x} * (100% - var(--w)))`,
								top: `calc(${y * 100}% - var(--w) / ${2 * ratio})`,
							} as CSSProperties
						}
					>
						<picture>
							<source media={PHONE} srcSet={`/orbit/phone/${id}.webp`} />
							<img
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
