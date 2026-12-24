import { Pause, Play } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import {
	DRAWN,
	type Paint,
	paintCity,
	playOpening,
	viewFor,
} from "./painted-city";

// Crops in public/home, made by scripts/painted-city.py.
const PHOTOS = {
	boat: "Everyone at the boat party",
	terrace: "Rooftop social",
	harbor: "By the Statue of Liberty",
	cup: "Builders Cup team in a row",
	stripe: "Stripe dinner",
	rooftop: "Laughing on the rooftop",
	team: "Builders Cup team",
	gesture: "Talking across the table",
	lantern: "Friends at dinner",
	poker: "Poker night",
	pasta: "Making pasta",
	round: "Dinner with Cory Levy",
	long: "Dinner with M13",
	office: "Pizza and board games at Harvey",
	dusk: "Rooftop mixer at dusk",
	candles: "Dinner by candlelight",
	sidewalk: "Sidewalk dinner",
	thumb: "Thumbs up on the rooftop",
	toast: "Smiling at dinner",
	kitchen: "Laughing in the kitchen",
	glasses: "A smile down the table",
	cap: "Looking over a poker hand",
	jersey: "Peace sign in a team jersey",
	grin: "Leaning into the photo",
} as const;
type Photo = keyof typeof PHOTOS;

type Tower = {
	/** Middle and width, in hundredths of the painting's width. */
	x: number;
	width: number;
	/** Where its roof is, in hundredths of the painting's height. */
	top: number;
	/** How far it sinks when the skyline changes, in the same units. */
	sinks: number;
	/** From the roof down. A floor narrower than the tower is a setback. */
	floors: readonly (readonly [Photo, number])[];
};

// Tall at both ends and low in the middle, like Manhattan. The headline is in the dip.
const WIDE: Tower[] = [
	{
		x: 3.4,
		width: 6.8,
		top: 18,
		sinks: 6,
		floors: [
			["cap", 1],
			["candles", 1],
		],
	},
	{
		x: 14.4,
		width: 11.6,
		top: 12,
		sinks: 8,
		floors: [
			["kitchen", 0.42],
			["poker", 0.72],
			["rooftop", 1],
			["cup", 1],
		],
	},
	{
		x: 32.6,
		width: 9,
		top: 38,
		sinks: 8,
		floors: [
			["toast", 0.56],
			["lantern", 1],
			["dusk", 1],
		],
	},
	{
		x: 44.2,
		width: 12.4,
		top: 49,
		sinks: 5,
		floors: [
			["terrace", 0.7],
			["stripe", 1],
		],
	},
	{
		x: 55,
		width: 7.6,
		top: 44,
		sinks: 6,
		floors: [
			["thumb", 0.62],
			["pasta", 1],
			["gesture", 1],
		],
	},
	{
		x: 66.2,
		width: 13.4,
		top: 50,
		sinks: 5,
		floors: [
			["office", 0.52],
			["boat", 1],
			["sidewalk", 1],
		],
	},
	{
		x: 76.4,
		width: 5.4,
		top: 32,
		sinks: 9,
		floors: [
			["grin", 1],
			["round", 1],
			["jersey", 1],
		],
	},
	{
		x: 86.4,
		width: 12,
		top: 12,
		sinks: 6,
		floors: [
			["glasses", 0.36],
			["team", 0.66],
			["long", 1],
			["harbor", 1],
		],
	},
];
const TALL: Tower[] = [
	{
		x: 17,
		width: 24,
		top: 25,
		sinks: 6,
		floors: [
			["kitchen", 0.48],
			["poker", 1],
			["rooftop", 1],
			["dusk", 1],
		],
	},
	{
		x: 45.4,
		width: 27,
		top: 45,
		sinks: 4,
		floors: [
			["terrace", 0.76],
			["stripe", 1],
			["pasta", 1],
		],
	},
	{
		x: 67.4,
		width: 14,
		top: 39,
		sinks: 6,
		floors: [
			["toast", 1],
			["candles", 1],
			["jersey", 1],
		],
	},
	{
		x: 86.6,
		width: 22,
		top: 23,
		sinks: 6,
		floors: [
			["grin", 0.5],
			["team", 1],
			["long", 1],
			["round", 1],
		],
	},
];

const CHANGE_EVERY = 2200;
// Seconds to paint the city, and when the towers go up.
const PAINT = 0.8;
const TOWERS = 0.72;
// How many screens of scrolling it takes for the sun to come up.
const SUNRISE = 0.55;

function Towers({ towers, className }: { towers: Tower[]; className: string }) {
	return towers.map(({ x, width, top, sinks, floors }, n) => (
		<div
			key={x}
			className={cn("tower", className)}
			style={
				{
					"--x": x,
					"--w": width,
					"--top": top,
					"--sinks": sinks,
					"--late": `${((n * 5) % towers.length) * 45}ms`,
				} as CSSProperties
			}
			data-sunk={n % 3 === 1 || undefined}
		>
			<div>
				{floors.map(([photo, share]) => (
					<img
						key={photo}
						decoding="async"
						src={`/home/${photo}.webp`}
						alt={PHOTOS[photo]}
						style={{ width: `${share * 100}%` }}
					/>
				))}
			</div>
		</div>
	));
}

export function Skyline() {
	const section = useRef<HTMLElement>(null);
	const city = useRef<HTMLCanvasElement>(null);
	const front = useRef<HTMLCanvasElement>(null);
	const [paused, setPaused] = useState(false);

	// Every so often one tower goes up or down.
	useEffect(() => {
		const root = section.current;
		if (!root || paused) return;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		let turn = 0;
		const timer = setInterval(() => {
			if (document.hidden || scrollY > innerHeight) return;
			const view = viewFor(innerWidth, innerHeight);
			const towers = root.querySelectorAll(`.tower-${view}`);
			// A stride that visits every tower and never two neighbours in a row.
			turn += view === "wide" ? 3 : 1;
			towers[turn % towers.length].toggleAttribute("data-sunk");
		}, CHANGE_EVERY);
		return () => clearInterval(timer);
	}, [paused]);

	// The city goes up in blue, then the towers. Scrolling brings the sun.
	useEffect(() => {
		const html = document.documentElement;
		const root = section.current;
		const canvas = city.current;
		if (!root || !canvas) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const opening = html.dataset.opening === "shut";
		let paint: Paint | null = null;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let settled: ReturnType<typeof setTimeout> | undefined;
		let painted = 0;
		let lit = 0;
		let drew = "";
		function light() {
			timer = undefined;
			const goal = reduced.matches
				? 1
				: Math.min(1, scrollY / (innerHeight * SUNRISE));
			lit += (goal - lit) * (reduced.matches ? 1 : 0.4);
			if (Math.abs(goal - lit) < 0.004) lit = goal;
			const drawing = `${painted} ${lit}`;
			if (paint && drawing !== drew) paint(painted, lit);
			drew = drawing;
			if (lit !== goal) request();
		}
		function request() {
			if (scrollY < innerHeight * 1.5)
				timer ??= setTimeout(light, 1000 / DRAWN);
		}
		const stop = playOpening(
			paintCity(canvas, front.current),
			(seconds, made) => {
				paint = made;
				const still = reduced.matches || !made;
				const t = still ? 1 : Math.floor(seconds * DRAWN) / DRAWN / PAINT;
				if (Math.min(1, t) !== painted) {
					painted = Math.min(1, t);
					light();
				}
				if (
					opening &&
					(still || seconds > TOWERS) &&
					html.dataset.opening === "shut"
				) {
					html.dataset.opening = "up";
					settled = setTimeout(() => delete html.dataset.opening, 1600);
				}
				return painted < 1 || (!still && seconds < TOWERS);
			},
		);
		window.addEventListener("scroll", request, { passive: true });
		return () => {
			stop();
			clearTimeout(timer);
			clearTimeout(settled);
			if (opening) delete html.dataset.opening;
			window.removeEventListener("scroll", request);
		};
	}, []);

	return (
		<section ref={section} className="skyline">
			<div className="city">
				<canvas ref={city} />
				<div className="towers">
					<Towers towers={WIDE} className="tower-wide" />
					<Towers towers={TALL} className="tower-tall" />
				</div>
				<canvas ref={front} />
			</div>
			<div className="skyline-title">
				<h1 className="pointer-events-none select-none font-medium text-center tracking-[-.045em] leading-[.94]">
					Ambition
					<br />
					loves<span className="hidden min-[700px]:inline"> </span>
					<br className="min-[700px]:hidden" />
					company
				</h1>
				<p className="mt-[2.2svh] text-center text-[13px] md:text-sm leading-snug">
					New York, NY
					<br />
					San Francisco, CA
				</p>
			</div>
			<button
				type="button"
				onClick={() => setPaused(!paused)}
				aria-label={paused ? "Play the skyline" : "Pause the skyline"}
				className="absolute right-2 bottom-2 grid size-11 place-items-center opacity-0 focus-visible:opacity-100"
			>
				{paused ? <Play size={16} /> : <Pause size={16} />}
			</button>
		</section>
	);
}
