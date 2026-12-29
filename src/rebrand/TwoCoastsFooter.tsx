import { Pause, Play } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";
import { wetPaint } from "./wet-paint";

// Positions are pixels in each painting.
type Painting = {
	name: string;
	size: readonly [number, number];
	bridgeHeight: number;
	// How far the bridge's image reaches above the scene's top edge.
	bridgeRise: number;
	widths: readonly number[];
	// Places the sky so its haze sits above the bridge; the pixel limit keeps its white top inside the footer.
	sky: string;
	// The cab follows the deck: its crest, how far it sags at `reach`, and where it enters and leaves.
	deck: { crest: number; y: number; sag: number; reach: number };
	drive: readonly [number, number];
	cab: number;
};

const WIDE: Painting = {
	name: "wide",
	size: [2752, 1336],
	bridgeHeight: 668,
	bridgeRise: 0,
	widths: [1600, 2752],
	sky: "w-full top-[max(-47%,-440px)]",
	deck: { crest: 1120, y: 542, sag: 47, reach: 1017 },
	drive: [650, 1990],
	cab: 42,
};

const TALL: Painting = {
	name: "tall",
	size: [1792, 1580],
	bridgeHeight: 420,
	bridgeRise: 45,
	widths: [1300],
	sky: "w-[190%] top-[max(-79%,-345px)]",
	deck: { crest: 766, y: 267, sag: 39, reach: 840 },
	drive: [170, 1600],
	cab: 54,
};

// Seconds on the scene's clock, which starts once the painting is half in view.
const DRIVE_START = 1.6;
const DRIVE_TIME = 12;
const RETURN_START = 34;
const LOOP = 64;
const PARKED = 7;
// How far the sky's paint runs per scene height scrolled, and per second after.
const SKY_PUSH = 0.9;
const SKY_DRIFT = 0.015;

function Scene({
	painting,
	paused,
	className,
}: {
	painting: Painting;
	paused: boolean;
	className: string;
}) {
	const scene = useRef<HTMLDivElement>(null);
	const front = useRef<HTMLDivElement>(null);
	const bridge = useRef<HTMLDivElement>(null);
	const cab = useRef<SVGSVGElement>(null);
	const sky = useRef<HTMLImageElement>(null);
	const wetSky = useRef<HTMLCanvasElement>(null);
	const frozen = useRef(paused);
	const redraw = useRef<() => void>(null);
	const { name, size, bridgeHeight, bridgeRise, widths } = painting;
	const [width, height] = size;
	const src = (layer: string) => ({
		src: `/footer/${name}-${layer}-${widths[0]}.webp`,
		srcSet: widths
			.map((w) => `/footer/${name}-${layer}-${w}.webp ${w}w`)
			.join(", "),
	});

	useEffect(() => {
		frozen.current = paused;
		redraw.current?.();
	}, [paused]);

	useEffect(() => {
		const root = scene.current;
		if (!root) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const { deck, drive } = painting;
		let started = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let seconds = 0;
		let rise = 0;
		let paint: ReturnType<typeof wetPaint> = null;
		let flowed = 0;

		function draw(now: number) {
			frame = 0;
			if (!root) return;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			const still = reduced.matches;
			const box = root.getBoundingClientRect();
			const goal = still
				? 1
				: Math.max(0, Math.min(1, (innerHeight - box.top) / box.height));
			rise = still ? 1 : rise + (goal - rise) * (1 - Math.exp(-9 * dt));
			if (Math.abs(goal - rise) < 0.0005) rise = goal;

			started ||= goal > 0.5;
			const moving = !still && !frozen.current;
			if (started && moving) seconds += dt;
			root.style.setProperty("--fog", moving ? "running" : "paused");

			// The bridge lifts out of the fog while the near rooftops settle.
			const lag = 1 - rise;
			if (bridge.current)
				bridge.current.style.transform = `translate3d(0,${lag * box.height * 0.2}px,0)`;
			if (front.current)
				front.current.style.transform = `translate3d(0,${lag * box.height * 0.07}px,0)`;

			// Scrolling pushes the sky's paint along its strokes; it glides to rest, then barely drifts.
			const travel = (innerHeight - box.top) / box.height;
			const push = travel * SKY_PUSH + seconds * SKY_DRIFT;
			if (!frozen.current) flowed += (push - flowed) * (1 - Math.exp(-3 * dt));
			if (wetSky.current) {
				wetSky.current.style.opacity = paint && !still ? "1" : "0";
				if (!still) paint?.(flowed);
			}

			if (cab.current) {
				const clock = still ? PARKED : seconds % LOOP;
				const homeward = clock >= RETURN_START;
				const t =
					(clock - (homeward ? RETURN_START : DRIVE_START)) / DRIVE_TIME;
				const fade = Math.max(0, Math.min(1, Math.min(t, 1 - t) * 24));
				const along = homeward ? 1 - t : t;
				const x = drive[0] + (drive[1] - drive[0]) * along;
				const y = deck.y + deck.sag * ((x - deck.crest) / deck.reach) ** 2;
				const scale = box.width / width;
				cab.current.style.opacity = String(fade);
				cab.current.style.transform = `translate3d(${x * scale}px,${y * scale}px,0) translate(-50%,-100%) scaleX(${homeward ? -1 : 1})`;
			}
			if (moving || rise !== goal) request();
		}
		function request() {
			if (visible && !frame) frame = requestAnimationFrame(draw);
		}
		redraw.current = request;

		const arriving = new IntersectionObserver(
			([entry]) => {
				if (!entry.isIntersecting) return;
				arriving.disconnect();
				const flow = new Image();
				flow.src = "/footer/sky-flow.webp";
				Promise.all([flow.decode(), sky.current?.decode()]).then(
					() => {
						if (redraw.current !== request || !wetSky.current || !sky.current)
							return;
						paint = wetPaint(wetSky.current, sky.current, flow);
						wetSky.current.addEventListener("webglcontextlost", () => {
							paint = null;
							request();
						});
						request();
					},
					() => {},
				);
			},
			{ rootMargin: "200% 0px" },
		);
		arriving.observe(root);
		// The sky reaches above the scene, so start before the rooftops arrive.
		const watching = new IntersectionObserver(
			([entry]) => {
				visible = entry.isIntersecting;
				last = 0;
				cancelAnimationFrame(frame);
				frame = 0;
				root.style.setProperty("--fog", "paused");
				request();
			},
			{ rootMargin: "0px 0px 50% 0px" },
		);
		watching.observe(root);
		const sizing = new ResizeObserver(request);
		sizing.observe(root);
		window.addEventListener("scroll", request, { passive: true });
		reduced.addEventListener("change", request);
		return () => {
			redraw.current = null;
			arriving.disconnect();
			watching.disconnect();
			sizing.disconnect();
			cancelAnimationFrame(frame);
			window.removeEventListener("scroll", request);
			reduced.removeEventListener("change", request);
		};
	}, [painting, width]);

	return (
		<div
			ref={scene}
			className={cn("relative -mb-px select-none", className)}
			style={{ aspectRatio: `${width} / ${height}` }}
		>
			<div
				className={cn(
					"absolute left-1/2 aspect-[2000/1116] -translate-x-1/2",
					painting.sky,
				)}
			>
				<img
					ref={sky}
					src="/footer/sky.webp"
					alt=""
					width={2000}
					height={1116}
					loading="lazy"
					decoding="async"
					className="absolute inset-0 size-full max-w-none"
				/>
				<canvas ref={wetSky} className="absolute inset-0 size-full opacity-0" />
			</div>
			<div ref={bridge} className="absolute inset-0">
				<svg
					ref={cab}
					aria-hidden="true"
					viewBox="0 0 42 17"
					className="absolute top-0 left-0 opacity-0"
					style={{ width: `${(painting.cab / width) * 100}%` }}
				>
					<path
						fill="#f2b01e"
						d="M2 13V8.5Q2 7 4 6.800L10 6L14 1.800Q15 1 16.500 1H25Q26.500 1 27.500 2L32 6.300L38 7.200Q40.500 7.600 40.500 9.500V13Z"
					/>
					<path
						fill="#23263a"
						d="M12.500 6L15.500 2.800H20V6ZM21.500 2.800H25.500L29 6H21.500Z"
					/>
					<path
						fill="#fff3c4"
						d="M18 0H23V1H18ZM38.500 8.500H40.500V10.500H38.500Z"
					/>
					<circle cx="10" cy="13.500" r="3.500" fill="#191a26" />
					<circle cx="32" cy="13.500" r="3.500" fill="#191a26" />
				</svg>
				<img
					{...src("bridge")}
					sizes="(min-width: 700px) 100vw, 116vw"
					alt=""
					width={width}
					height={bridgeHeight}
					loading="lazy"
					decoding="async"
					className="absolute left-0 w-full h-auto max-w-none"
					style={{ top: `${(-bridgeRise / height) * 100}%` }}
				/>
			</div>
			<div className="footer-fog footer-fog-far" />
			<div ref={front} className="absolute inset-y-0 -inset-x-px">
				<img
					{...src("front")}
					sizes="(min-width: 700px) 100vw, 116vw"
					alt="A painting of New York brownstones running into San Francisco's hills, on a sunny morning, with a long rooftop table set for lunch and the Brooklyn Bridge reaching between the two in the mist"
					width={width}
					height={height}
					loading="lazy"
					decoding="async"
					className="absolute inset-0 size-full max-w-none"
				/>
			</div>
			<div className="footer-fog footer-fog-near" />
		</div>
	);
}

const LEGAL = [
	{ href: "/privacy", label: "Privacy" },
	{ href: "/terms", label: "Terms" },
];
const linkClass = "py-1 underline-offset-4 hover:underline";

export function TwoCoastsFooter({ credit }: { credit?: ReactNode }) {
	const [paused, setPaused] = useState(false);
	return (
		<footer
			aria-label="Chelsea Commons"
			className="relative overflow-clip bg-white text-black"
		>
			<div className="relative z-10 flex flex-col gap-8 px-4 pt-24 pb-12 min-[700px]:flex-row min-[700px]:items-start min-[700px]:justify-between md:px-10 min-[700px]:pt-32 min-[700px]:pb-[62px]">
				<div className="shrink-0">
					<p className="text-base">New York and San Francisco</p>
					{credit}
				</div>
				<nav
					aria-label="Footer"
					className="-my-1 grid grid-cols-[auto_1fr] gap-x-8 gap-y-1 text-base min-[700px]:flex min-[700px]:gap-5 lg:gap-8"
				>
					<a href="mailto:hey@chelseacommons.co" className={linkClass}>
						hey@chelseacommons.co
					</a>
					<a
						href="https://www.linkedin.com/company/the-chelsea-commons/"
						target="_blank"
						rel="noopener noreferrer"
						className={linkClass}
					>
						LinkedIn
					</a>
					{/* These pages have the old design, so they open beside this one. */}
					{LEGAL.map(({ href, label }) => (
						<a
							key={href}
							href={href}
							target="_blank"
							rel="noopener noreferrer"
							className={linkClass}
						>
							{label}
						</a>
					))}
				</nav>
			</div>
			<Scene
				painting={WIDE}
				paused={paused}
				className="hidden min-[700px]:block"
			/>
			<Scene
				painting={TALL}
				paused={paused}
				className="w-[116%] -ml-[13%] min-[700px]:hidden"
			/>
			<button
				type="button"
				aria-label={paused ? "Play footer scene" : "Pause footer scene"}
				onClick={() => setPaused(!paused)}
				className="absolute right-5 bottom-5 rounded-full bg-white p-3 opacity-0 pointer-events-none motion-reduce:hidden focus-visible:opacity-100 focus-visible:pointer-events-auto"
			>
				{paused ? (
					<Play size={14} fill="currentColor" />
				) : (
					<Pause size={14} fill="currentColor" />
				)}
			</button>
		</footer>
	);
}
