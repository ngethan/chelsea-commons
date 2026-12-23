import { Link } from "@tanstack/react-router";
import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/utils";

// Positions are pixels in each painting. An unlit patch is
// [x, y, width, height, atlas x, atlas y] and covers one lit window.
type Patch = readonly [number, number, number, number, number, number];
type Painting = {
	name: string;
	size: readonly [number, number];
	bridgeHeight: number;
	widths: readonly number[];
	// The cab follows the deck: its crest, how far it sags at `reach`, and where it enters and leaves.
	deck: { crest: number; y: number; sag: number; reach: number };
	drive: readonly [number, number];
	cab: number;
	atlas: readonly [number, number];
	newYork: readonly Patch[];
	sanFrancisco: readonly Patch[];
	dinner: Patch;
};

const WIDE: Painting = {
	name: "wide",
	size: [2752, 1336],
	bridgeHeight: 668,
	widths: [1600, 2752],
	deck: { crest: 1130, y: 575, sag: 13, reach: 950 },
	drive: [650, 2130],
	cab: 42,
	atlas: [960, 554],
	newYork: [
		[120, 400, 60, 148, 804, 0],
		[208, 648, 52, 60, 842, 352],
		[212, 904, 52, 100, 416, 352],
		[272, 412, 56, 164, 746, 0],
		[276, 896, 52, 172, 692, 0],
		[356, 528, 48, 132, 204, 352],
		[420, 728, 48, 144, 866, 0],
		[468, 796, 44, 68, 738, 352],
		[576, 696, 48, 108, 254, 352],
		[604, 572, 48, 40, 146, 494],
		[624, 844, 48, 104, 304, 352],
		[1340, 1172, 52, 140, 0, 352],
		[1636, 1172, 40, 60, 896, 352],
		[1888, 1300, 60, 36, 196, 494],
	],
	sanFrancisco: [
		[2132, 704, 44, 76, 692, 352],
		[2272, 616, 56, 100, 470, 352],
		[2336, 620, 40, 44, 62, 494],
		[2412, 756, 60, 60, 0, 494],
		[2428, 588, 60, 104, 354, 352],
		[2464, 396, 108, 96, 528, 352],
		[2532, 592, 40, 44, 104, 494],
		[2568, 956, 148, 136, 54, 352],
		[2584, 808, 52, 92, 638, 352],
		[2600, 456, 56, 64, 784, 352],
	],
	dinner: [610, 890, 690, 350, 0, 0],
};

const TALL: Painting = {
	name: "tall",
	size: [1792, 1580],
	bridgeHeight: 375,
	widths: [1300],
	deck: { crest: 750, y: 259, sag: 12, reach: 978 },
	drive: [170, 1600],
	cab: 54,
	atlas: [960, 646],
	newYork: [
		[116, 448, 60, 212, 672, 0],
		[200, 784, 56, 60, 700, 432],
		[204, 1100, 52, 176, 842, 0],
		[268, 500, 52, 196, 788, 0],
		[268, 1092, 52, 204, 734, 0],
		[348, 640, 48, 156, 50, 432],
		[408, 888, 48, 164, 896, 0],
		[456, 888, 48, 160, 0, 432],
		[560, 844, 52, 128, 296, 432],
		[608, 1028, 48, 92, 392, 432],
		[660, 972, 40, 64, 596, 432],
		[772, 1064, 40, 96, 350, 432],
		[1316, 1428, 52, 152, 100, 432],
		[1536, 1480, 52, 92, 442, 432],
	],
	sanFrancisco: [
		[1312, 452, 36, 52, 922, 432],
		[1328, 576, 36, 52, 50, 594],
		[1464, 616, 60, 56, 758, 432],
		[1480, 480, 60, 64, 638, 432],
		[1516, 236, 100, 56, 820, 432],
		[1588, 476, 40, 52, 88, 594],
		[1616, 832, 140, 144, 154, 432],
		[1632, 676, 48, 88, 496, 432],
	],
	dinner: [600, 1110, 670, 430, 0, 0],
};

// Seconds on the scene's clock, which starts once the painting is half in view.
const DRIVE_START = 1.6;
const DRIVE_TIME = 12;
const RETURN_START = 34;
const LOOP = 64;
const PARKED = 7;

// Lights come on in New York, then dinner, then San Francisco as the cab arrives.
function lightsOnAt({ newYork, sanFrancisco }: Painting) {
	return [
		...newYork.map((_, i) => 0.5 + ((i * 5) % newYork.length) * 0.17),
		...sanFrancisco.map(
			(_, i) =>
				DRIVE_START +
				DRIVE_TIME * 0.72 +
				((i * 3) % sanFrancisco.length) * 0.32,
		),
		3.2,
	];
}

// Later, someone steps out of a room for a few seconds now and then.
function steppedOut(i: number, seconds: number) {
	const period = 23 + i * 4;
	return i % 5 === 1 && seconds > 20 && (seconds + i * 7) % period < 4;
}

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
	const unlit = useRef<HTMLDivElement>(null);
	const [near, setNear] = useState(false);
	const frozen = useRef(paused);
	const redraw = useRef<() => void>(null);
	const { name, size, bridgeHeight, widths, atlas } = painting;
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
		const onAt = lightsOnAt(painting);
		const { deck, drive } = painting;
		let ready = false;
		let started = false;
		let dark = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let seconds = 0;
		let rise = 0;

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

			if (!started) {
				// Only darken windows nobody has seen lit yet.
				dark = ready && !still;
				started = goal > 0.5;
			}
			const moving = !still && !frozen.current;
			if (started && moving) seconds += dt;
			root.style.setProperty("--fog", moving ? "running" : "paused");

			// The bridge lifts out of the fog while the near rooftops settle.
			const lag = 1 - rise;
			if (bridge.current)
				bridge.current.style.transform = `translate3d(0,${lag * box.height * 0.2}px,0)`;
			if (front.current)
				front.current.style.transform = `translate3d(0,${lag * box.height * 0.07}px,0)`;

			for (const [i, patch] of Array.from(
				unlit.current?.children ?? [],
			).entries()) {
				const waiting = dark && !still && seconds < onAt[i];
				const off =
					waiting || (!still && i < onAt.length - 1 && steppedOut(i, seconds));
				if (!(patch instanceof HTMLElement)) continue;
				// Go dark at once, before the painting is seen, and light up slowly.
				patch.style.transitionDuration = waiting ? "0s" : "";
				patch.style.opacity = off ? "1" : "0";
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
				setNear(true);
				const image = new Image();
				image.src = `/footer/${name}-unlit.webp`;
				image.decode().then(
					() => {
						ready = true;
					},
					() => {},
				);
			},
			{ rootMargin: "200% 0px" },
		);
		arriving.observe(root);
		const watching = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			last = 0;
			cancelAnimationFrame(frame);
			frame = 0;
			root.style.setProperty("--fog", "paused");
			request();
		});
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
	}, [painting, name, width]);

	return (
		<div
			ref={scene}
			className={cn(
				"relative -mb-px select-none pointer-events-none",
				className,
			)}
			style={{ aspectRatio: `${width} / ${height}` }}
		>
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
					className="absolute top-0 left-0 w-full h-auto max-w-none"
				/>
			</div>
			<div className="footer-fog footer-fog-far" />
			<div ref={front} className="absolute inset-0">
				<img
					{...src("front")}
					sizes="(min-width: 700px) 100vw, 116vw"
					alt="A painting of New York brownstones running into San Francisco's hills, with a long table set for dinner on a rooftop and the Golden Gate Bridge joining the two in the fog"
					width={width}
					height={height}
					loading="lazy"
					decoding="async"
					className="absolute inset-0 size-full max-w-none"
				/>
				<div ref={unlit}>
					{near &&
						[
							...painting.newYork,
							...painting.sanFrancisco,
							painting.dinner,
						].map(([x, y, w, h, atlasX, atlasY]) => (
							<div
								key={`${x}-${y}`}
								className="absolute opacity-0 transition-opacity duration-700 ease-out"
								style={{
									left: `${(x / width) * 100}%`,
									top: `${(y / height) * 100}%`,
									width: `${(w / width) * 100}%`,
									height: `${(h / height) * 100}%`,
									backgroundImage: `url(/footer/${name}-unlit.webp)`,
									backgroundSize: `${(atlas[0] / w) * 100}% ${(atlas[1] / h) * 100}%`,
									backgroundPosition: `${(atlasX / (atlas[0] - w)) * 100}% ${(atlasY / (atlas[1] - h)) * 100}%`,
								}}
							/>
						))}
				</div>
			</div>
			<div className="footer-fog footer-fog-near" />
		</div>
	);
}

const linkClass = "py-1 underline-offset-4 hover:underline";

export function TwoCoastsFooter() {
	const [paused, setPaused] = useState(false);
	return (
		<footer className="relative overflow-clip bg-white text-black">
			<div className="flex flex-col gap-8 px-6 pt-24 pb-10 min-[700px]:flex-row min-[700px]:items-start min-[700px]:justify-between min-[700px]:px-12 min-[700px]:pt-32 min-[700px]:pb-6">
				<div className="shrink-0">
					<p className="text-[26px] font-bold leading-none tracking-[-.04em]">
						Chelsea Commons
					</p>
					<p className="mt-3 text-base text-neutral-600">
						New York and San Francisco
					</p>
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
					<Link to="/privacy" className={linkClass}>
						Privacy
					</Link>
					<Link to="/terms" className={linkClass}>
						Terms
					</Link>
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
