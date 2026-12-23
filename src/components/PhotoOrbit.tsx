import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DUSK_TURN, lightAt } from "../lib/orbit-light";

// WebP id, description, can lead the foreground
const photos = [
	[10, "Boat party", true],
	[15, "Friends on the rooftop", false],
	[14, "Making pasta", true],
	[1, "Poker night", false],
	[34, "By the Statue of Liberty", true],
	[5, "Friends at dinner", false],
	[11, "Dinner by the wine shelves", true],
	[16, "Rooftop mixer", false],
	[7, "Talking across the table", false],
	[27, "Pizza and board games at Harvey", true],
	[26, "Dinner with M13", false],
	[32, "Builders Cup", true],
	[2, "Dinner by candlelight", false],
	[9, "Dinner with Cory Levy", false],
	[13, "Sidewalk dinner", true],
	[19, "Builders Cup team", false],
	[33, "Rooftop social", false],
	[28, "Stripe dinner", true],
	[29, "Dinner with Lerer Hippeau", false],
] as const;
const count = photos.length;
const step = (2 * Math.PI) / count;

// Seconds the opening sweep takes, and how far round the ring travels in it.
const OPENING = 5;
const SWEEP = 2.3;
// New York gets dark first. San Francisco follows this much of a turn later.
const TIME_ZONE = 0.035;

const LIGHTS = ["day", "dusk", "night"] as const;
const CITIES = [
	[
		"ny",
		1307,
		"left-[-9cqh] top-[56cqh] h-[60cqh] min-[700px]:landscape:left-[min(0px,11.8cqw-25.3cqh)] min-[700px]:landscape:top-[8cqh] min-[700px]:landscape:h-[90cqh]",
	],
	[
		"sf",
		1445,
		"left-[calc(93cqw-42cqh)] top-[10cqh] h-[86cqh] min-[700px]:landscape:left-auto min-[700px]:landscape:right-[min(0px,16cqw-45cqh)] min-[700px]:landscape:top-0 min-[700px]:landscape:h-full",
	],
] as const;

/** Fog in the colour of the light, for the painting's feet and the page below it. */
export function Fog({ className }: { className: string }) {
	return (
		<div
			aria-hidden="true"
			className={`pointer-events-none absolute inset-x-0 ${className}`}
		>
			{LIGHTS.map((light) => (
				<div
					key={light}
					data-light={light}
					className="absolute inset-0 opacity-0"
					style={{ background: `var(--fog-${light})` }}
				/>
			))}
		</div>
	);
}

export function PhotoOrbit() {
	const scene = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const freeze = useRef(false);
	const redraw = useRef<() => void>(null);
	useEffect(() => {
		freeze.current = paused;
		redraw.current?.();
	}, [paused]);

	useEffect(() => {
		if (!scene.current) return;
		const root = scene.current;
		redraw.current = requestDraw;
		const cards = Array.from(
			root.querySelectorAll<HTMLImageElement>("[data-print]"),
		);
		const page = root.closest<HTMLElement>(".hero");
		const cities = Array.from(
			root.querySelectorAll<HTMLElement>("[data-city]"),
		);
		// Each plate fades over the one before it, once it has loaded.
		const plates = Array.from(
			(page ?? root).querySelectorAll<HTMLElement>("[data-light]"),
			(plate) => ({
				plate,
				light: plate.dataset.light,
				lag: plate.dataset.plate === "sf" ? TIME_ZONE : 0,
				shown: 0,
			}),
		);
		let ready = false;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let width = 0;
		let height = 0;
		let phone = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let elapsed = 0;
		let phase = 0;
		let velocity = 0;
		let releaseSpeed = 0;
		let drift = 0;
		let drag = 0;
		let scroll = 0;
		let radius = 0;
		let stripStep = 0;
		let flat = 0;
		const prints: { cropX: number; cropY: number; ringScale: number }[] = [];
		let x = 0;
		let y = 0;
		let targetX = 0;
		let targetY = 0;
		let press: PointerEvent | null = null;
		let previous = 0;
		let stamp = 0;
		let dragged = false;
		function draw(now: number) {
			frame = 0;
			if (!height) return;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			const still = reduced.matches;
			const frozen = freeze.current || still;
			const ease = (rate: number) => 1 - Math.exp(-rate * dt);
			const goal = still
				? 0
				: Math.max(0, Math.min(1, -root.getBoundingClientRect().top / height));
			scroll += (goal - scroll) * ease(14);
			if (Math.abs(goal - scroll) < 0.0001 || still) scroll = goal;
			if (still) elapsed = OPENING;
			if (!frozen) {
				if (ready) elapsed += dt;
				// Let the idle motor slow down independently of a throw.
				drift += ((press ? 0 : 0.082) - drift) * ease(press ? 22 : 4);
				phase += dt * drift;
				x += (targetX - x) * ease(4);
				y += (targetY - y) * ease(4);
				const friction = press ? 26 : 3.2;
				drag += (velocity * ease(friction)) / friction;
				velocity *= Math.exp(-friction * dt);
			}
			// Carry the last few pixels of a swipe through release.
			const follow = frozen ? drag : drag * ease(32);
			phase += follow;
			drag -= follow;
			if (!frozen || scroll !== goal) requestDraw();
			// Straighten the front arc into a contact strip as the headline leaves.
			const t = Math.min(1, scroll / 0.56);
			flat = t * t * (3 - 2 * t);
			root.parentElement?.style.setProperty(
				"--cue",
				String(Math.max(0, 1 - scroll * 6)),
			);
			root.parentElement?.style.setProperty(
				"--cue-visibility",
				scroll >= 1 / 6 ? "hidden" : "visible",
			);
			// Glide through the morning, whip round as the sun drops, then coast.
			const intro = Math.max(0, 1 - elapsed / 1.95) ** 3 * (1 - flat);
			const sweep = SWEEP * (1 - Math.min(1, elapsed / OPENING) ** 2) ** 5;
			const rotation = phase + flat * 0.28 - sweep;
			paint(DUSK_TURN + (phase - sweep) / (2 * Math.PI), dt, still);
			const rise = height * 0.28;
			for (const [i, card] of cards.entries()) {
				const target = i * step + rotation;
				// Increase spacing on the tight turns without disturbing the strip.
				const angle = phone
					? target
					: target - 0.055 * Math.sin(2 * target) * (1 - flat);
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				const far = Math.max(0, -depth);
				const jitter = Math.sin(i * 8.2 + elapsed * 0.52);
				const z = depth * 0.22 * (1 - flat);
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = 1 - z;
				const spread = 1 + intro * (0.21 + 0.16 * jitter);
				const dx =
					side * radius * spread + width * (0.003 * jitter + x * 0.032 * depth);
				const dy =
					depth * rise * spread +
					height * (0.008 * jitter - 0.017 * side + y * 0.03 * depth);
				const stripX = (Math.atan2(side, depth) / step) * stripStep;
				const mix = flat * Math.max(0, 1 - 2 * far);
				const px = dx * (1 - mix) + stripX * mix;
				const py = dy * (1 - mix) + height * 0.31 * mix;
				const hidden =
					Math.abs(px) > width / 2 + stripStep || flat * far >= 1 / 6;
				if (card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const { ringScale, cropX, cropY } = prints[i];
				const growth = (1 - flat) * (1 - 0.39 * side ** 2) * ringScale + flat;
				const scale = (1 - 0.83 * intro) * growth;
				// Crop only as the prints grow, so the visible edges glide together.
				const crop = flat / growth;
				card.style.clipPath = flat
					? `inset(${cropY * crop}px ${cropX * crop}px round 5px)`
					: "";
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 16 + x * 12) * (1 - flat)}deg) rotateX(${(y * -10 - depth * 8) * (1 - flat)}deg) rotateZ(${(jitter * 3.5 + side * 2 - intro * 19) * (1 - flat)}deg) scale(${scale})`;
				card.style.opacity = String(
					(1 - intro) * Math.max(0, 1 - flat * far * 6),
				);
				// Pass behind the towers, then change sides over open sky.
				card.style.zIndex =
					depth > (side < 0 ? -0.4 : -0.1) || flat > 0.5 ? "3" : "1";
			}
		}
		function paint(turn: number, dt: number, still: boolean) {
			const arrival = 1 - Math.max(0, 1 - elapsed / 1.8) ** 3;
			for (const layer of plates) {
				const { plate, light, lag } = layer;
				const loading = plate instanceof HTMLImageElement && !plate.complete;
				const target = loading
					? 0
					: light === "day"
						? arrival
						: lightAt(turn - lag)[light === "dusk" ? "dusk" : "night"];
				layer.shown = still
					? target
					: layer.shown + (target - layer.shown) * (1 - Math.exp(-9 * dt));
				const opacity = layer.shown < 0.004 ? 0 : Math.min(1, layer.shown);
				plate.style.opacity = opacity.toFixed(3);
				plate.style.visibility = opacity ? "visible" : "hidden";
				// The sky darkens from the top, so the nav turns white before the headline.
				if (page && plate.dataset.plate === "sky" && light === "dusk")
					page.dataset.dark =
						opacity > 0.82 ? "headline nav" : opacity > 0.64 ? "nav" : "";
			}
			for (const [i, city] of cities.entries()) {
				const sink = (1 - arrival) * 0.16 + scroll * 0.18;
				city.style.transform = `translate3d(${x * (i ? -14 : -20)}px,${sink * height}px,0)`;
			}
		}
		function requestDraw() {
			if (visible && !frame) frame = requestAnimationFrame(draw);
		}
		function resize() {
			width = root.clientWidth;
			height = root.clientHeight;
			phone = width < 700 || height > width * 1.1;
			radius = width * (phone ? 1.23 : 0.44);
			const size = phone
				? Math.min(width * 0.35, height * 0.163)
				: Math.min(width * 0.112, height * 0.195);
			// Lay out at full strip resolution, then scale down into the ring.
			const stripHeight = Math.min(
				width * (phone ? 0.42 : 0.19),
				height * 0.3,
				320,
			);
			const stripWidth = stripHeight * (phone ? 0.92 : 1.2);
			stripStep = stripWidth + (phone ? 8 : 18);
			for (const [i, card] of cards.entries()) {
				const aspect = card.naturalWidth / card.naturalHeight || 1;
				const w = Math.max(stripWidth, stripHeight * aspect);
				card.style.width = `${w}px`;
				prints[i] = {
					cropX: (w - stripWidth) / 2,
					cropY: (w / aspect - stripHeight) / 2,
					ringScale: (size * (photos[i][2] ? 1 : 0.64)) / w,
				};
			}
			requestDraw();
		}
		function leave() {
			targetX = 0;
			targetY = 0;
		}
		function down(e: PointerEvent) {
			if (!e.isPrimary || e.button !== 0) return;
			press = e;
			previous = e.clientX;
			stamp = e.timeStamp;
			dragged = false;
			releaseSpeed = 0;
			requestDraw();
		}
		function move(e: PointerEvent) {
			if (!e.isPrimary) return;
			if (!press) {
				targetX = e.clientX / width - 0.5;
				targetY = e.clientY / height - 0.5;
				return;
			}
			if (!dragged && Math.abs(e.clientX - press.clientX) < 5) return;
			dragged = true;
			root.setPointerCapture(e.pointerId);
			const dragRadius = radius * (1 - flat) + (stripStep / step) * flat;
			const delta =
				((e.clientX - previous) / dragRadius) *
				(press.clientY < root.getBoundingClientRect().top + height / 2
					? -1
					: 1);
			drag += delta;
			const ms = Math.max(1, e.timeStamp - stamp);
			const speed = 3 * Math.tanh((delta * 1000) / (3 * ms));
			releaseSpeed += (speed - releaseSpeed) * (1 - Math.exp(-ms / 60));
			previous = e.clientX;
			stamp = e.timeStamp;
			requestDraw();
		}
		function up(e: PointerEvent) {
			if (e.pointerId !== press?.pointerId) return;
			press = null;
			velocity =
				e.type === "pointercancel" || freeze.current || reduced.matches
					? 0
					: releaseSpeed * Math.exp(-(e.timeStamp - stamp) / 75);
			requestDraw();
		}
		// Hold the opening for the first two paintings, but not for long.
		const begin = () => {
			ready = true;
		};
		const patience = setTimeout(begin, 2500);
		Promise.allSettled(
			plates
				.filter(({ light }) => light !== "night")
				.map(
					({ plate }) => plate instanceof HTMLImageElement && plate.decode(),
				),
		).then(begin);
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) requestDraw();
			else {
				cancelAnimationFrame(frame);
				frame = 0;
			}
		});
		observer.observe(root);
		const sizing = new ResizeObserver(resize);
		sizing.observe(root);
		root.addEventListener("load", resize, true);
		root.addEventListener("pointerleave", leave);
		root.addEventListener("pointerdown", down);
		root.addEventListener("pointermove", move);
		window.addEventListener("pointerup", up);
		window.addEventListener("pointercancel", up);
		window.addEventListener("scroll", requestDraw);
		reduced.addEventListener("change", requestDraw);
		return () => {
			redraw.current = null;
			clearTimeout(patience);
			observer.disconnect();
			sizing.disconnect();
			root.removeEventListener("load", resize, true);
			cancelAnimationFrame(frame);
			root.removeEventListener("pointerleave", leave);
			root.removeEventListener("pointerdown", down);
			root.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
			window.removeEventListener("scroll", requestDraw);
			reduced.removeEventListener("change", requestDraw);
		};
	}, []);
	return (
		<>
			<button
				className="absolute z-10 right-5 bottom-5 bg-white p-3 rounded-full motion-reduce:hidden opacity-0 pointer-events-none focus-visible:opacity-100 focus-visible:pointer-events-auto"
				type="button"
				aria-label={paused ? "Play orbit" : "Pause orbit"}
				onClick={() => setPaused(!paused)}
			>
				{paused ? (
					<Play size={14} fill="currentColor" />
				) : (
					<Pause size={14} fill="currentColor" />
				)}
			</button>
			<div
				ref={scene}
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none perspective-[1000px] isolate [container-type:size]"
			>
				{LIGHTS.map((light) => (
					<img
						key={light}
						data-plate="sky"
						data-light={light}
						src={`/hero/sky-${light}.webp`}
						alt=""
						draggable={false}
						className="pointer-events-none absolute inset-x-0 top-0 h-[118%] w-full max-w-none object-cover opacity-0"
					/>
				))}
				{CITIES.map(([city, width, place]) => (
					<div
						key={city}
						data-city
						className={`pointer-events-none absolute z-2 ${place}`}
						style={{ aspectRatio: `${width} / 1536` }}
					>
						{LIGHTS.map((light) => (
							<img
								key={light}
								data-plate={city}
								data-light={light}
								src={`/hero/${city}-${light}-1536.webp`}
								srcSet={`/hero/${city}-${light}-900.webp ${Math.round((width * 900) / 1536)}w, /hero/${city}-${light}-1536.webp ${width}w`}
								sizes={`${Math.round((width / 1536) * 100)}vh`}
								alt=""
								draggable={false}
								className="absolute inset-0 size-full max-w-none opacity-0"
							/>
						))}
					</div>
				))}
				<Fog className="bottom-0 z-2 h-[26%] mask-t-from-25%" />
				{photos.map(([id, label]) => (
					<img
						key={id}
						data-print
						draggable={false}
						className="absolute top-1/2 left-1/2 max-w-none rounded-[5px] pointer-events-none opacity-0"
						src={`/orbit/${id}.webp`}
						alt={label}
						onError={(e) => {
							e.currentTarget.style.display = "none";
						}}
					/>
				))}
			</div>
		</>
	);
}
