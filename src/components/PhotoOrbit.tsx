import { Pause, Play } from "lucide-react";
import { type ComponentProps, useEffect, useRef, useState } from "react";
import { createOrbit } from "./orbit-gl";

// WebP id, description, can lead the foreground, light color for the print
const photos = [
	[10, "Boat party", true, "#488aff"],
	[15, "Friends on the rooftop", false, "#ff728e"],
	[14, "Making pasta", true, "#ff6942"],
	[1, "Poker night", false, "#16cf9a"],
	[34, "By the Statue of Liberty", true, "#23c8e6"],
	[5, "Friends at dinner", false, "#fe5669"],
	[11, "Dinner by the wine shelves", true, "#ff7440"],
	[16, "Rooftop mixer", false, "#ab7bff"],
	[7, "Talking across the table", false, "#ff8846"],
	[27, "Pizza and board games at Harvey", true, "#ff5570"],
	[26, "Dinner with M13", false, "#3da3fb"],
	[32, "Builders Cup", true, "#ffad13"],
	[2, "Dinner by candlelight", false, "#ff633b"],
	[9, "Dinner with Cory Levy", false, "#fe748b"],
	[13, "Sidewalk dinner", true, "#348aff"],
	[19, "Builders Cup team", false, "#9585ff"],
	[33, "Rooftop social", false, "#ff6195"],
	[28, "Stripe dinner", true, "#ff7637"],
	[29, "Dinner with Lerer Hippeau", false, "#46e5c1"],
] as const;
const count = photos.length;
const step = (2 * Math.PI) / count;

export function OrbitPhoto({
	photo,
	alt,
	...props
}: ComponentProps<"img"> & { photo: number }) {
	return (
		<picture>
			<source
				media="(max-width: 600px)"
				srcSet={`/orbit/small/${photo}.webp`}
			/>
			<img {...props} src={`/orbit/${photo}.webp`} alt={alt} />
		</picture>
	);
}

export function PhotoOrbit() {
	const scene = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const wash = useRef<HTMLDivElement>(null);
	const bounce = useRef<HTMLDivElement>(null);
	const freeze = useRef(false);
	const redraw = useRef<() => void>(null);
	useEffect(() => {
		freeze.current = paused;
		redraw.current?.();
	}, [paused]);

	useEffect(() => {
		if (!scene.current) return;
		const root = scene.current;
		// The prerendered home page has no query string. Pick the preview after hydration.
		const room = new URLSearchParams(window.location.search).get("room");
		if (
			wash.current &&
			(room === "dinner" || room === "felt" || room === "original")
		) {
			wash.current.dataset.room = room;
		}
		redraw.current = requestDraw;
		const cards = Array.from(root.querySelectorAll("img"));
		const canvas = root.querySelector("canvas");
		if (!canvas) return;
		let renderer = createOrbit(canvas, cards);
		const order = cards.map((_, i) => i);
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
		let swing = 0;
		let front = -1;
		let radius = 0;
		let stripStep = 0;
		let flat = 0;
		const prints: {
			w: number;
			h: number;
			cropX: number;
			cropY: number;
			ringScale: number;
		}[] = [];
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
			const travel = (goal - scroll) * ease(14);
			scroll += travel;
			if (Math.abs(goal - scroll) < 0.0001 || still) scroll = goal;
			if (still) {
				elapsed = 2;
				phase = 0;
				swing = 0;
				velocity = 0;
				drag = 0;
				x = 0;
				y = 0;
			}
			if (!frozen) {
				elapsed += dt;
				// Let the idle motor slow down independently of a throw.
				drift += ((press ? 0 : 0.082) - drift) * ease(press ? 22 : 4);
				phase += dt * drift;
				x += (targetX - x) * ease(4);
				y += (targetY - y) * ease(4);
				if (!press)
					velocity = Math.max(-7, Math.min(7, velocity + travel * 13));
				const friction = press ? 26 : 1.28 + flat * 3.5;
				swing += (Math.tanh((velocity + drag * 25) / 3) - swing) * ease(7);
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
			// Arrive along the same arc as the idle drift, easing out to its speed.
			const intro = still
				? 0
				: Math.exp(-4.8 * elapsed) * (1 + 4.8 * elapsed) * (1 - flat);
			const rotation = phase + flat * 0.28 - 1.12 * intro;
			const nearest = ((Math.round(-rotation / step) % count) + count) % count;
			if (nearest !== front) {
				front = nearest;
				if (wash.current) wash.current.style.backgroundColor = photos[front][3];
				if (bounce.current)
					bounce.current.style.backgroundColor =
						photos[(front + count - 1) % count][3];
			}
			// The rim banks into the throw a beat behind the hand.
			const bank = renderer
				? (swing + 2.4 * intro * (1 - intro)) * (1 - flat)
				: 0;
			const rise = height * (0.28 - 0.007 * bank ** 2);
			renderer?.clear();
			if (renderer)
				order.sort(
					(a, b) =>
						Math.cos(a * step + rotation) - Math.cos(b * step + rotation),
				);
			for (const i of order) {
				const card = cards[i];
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
				const spread = 1 - 0.045 * bank ** 2 + intro * (0.21 + 0.16 * jitter);
				const dx =
					side * radius * spread + width * (0.003 * jitter + x * 0.032 * depth);
				const dy =
					depth * rise * spread +
					height *
						(0.008 * jitter -
							0.017 * side +
							y * 0.033 * depth +
							(phone ? 0.13 : 0.069) * side * bank);
				const stripX = (Math.atan2(side, depth) / step) * stripStep;
				const mix = flat * Math.max(0, 1 - 2 * far);
				const px = dx * (1 - mix) + stripX * mix;
				const py = dy * (1 - mix) + height * 0.31 * mix;
				const hidden =
					Math.abs(px) > width / 2 + stripStep || flat * far >= 1 / 6;
				if (!renderer && card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const { w, h, ringScale, cropX, cropY } = prints[i];
				const growth = (1 - flat) * (1 - 0.39 * side ** 2) * ringScale + flat;
				const scale = (1 - 0.44 * intro) * growth;
				// Crop only as the prints grow, so the visible edges glide together.
				const crop = flat / growth;
				if (renderer) {
					const ring = 1 - flat;
					const turn = phone ? side * 2.05 : side;
					// Start turning the outgoing print about a quarter-screen from center.
					const outward = phone
						? Math.min(1, Math.max(0, Math.sign(side) * bank * depth * 3))
						: 0;
					const tip = Math.min(1, Math.abs(turn) * (1 + 0.78 * outward));
					const yaw =
						(turn * 0.43 +
							x * 0.46 +
							Math.sign(turn) *
								tip ** (10 - 7 * outward) *
								(0.58 + Math.abs(bank) * 2) +
							bank * 0.54) *
						ring;
					const pitch =
						(y * -0.4 - depth * 0.12 + 0.16 * jitter + swing * 0.25 * side) *
						ring;
					const roll =
						(jitter * 0.095 +
							side * 0.055 -
							intro * 0.33 +
							bank * depth * 0.31) *
						ring;
					const bend = (0.14 * jitter + 0.24 * side + 0.39 * bank) * ring;
					renderer.draw(i, {
						x: px,
						y: py,
						width: (w * scale) / distance,
						height: (h * scale) / distance,
						u: 1 - (2 * cropX * crop) / w,
						v: 1 - (2 * cropY * crop) / h,
						yaw,
						pitch,
						roll,
						bend,
						opacity:
							(1 - far * 0.09) * (1 - intro) * Math.max(0, 1 - flat * far * 6),
						blur: far * far * 1.18,
					});
					continue;
				}
				card.style.clipPath = flat
					? `inset(${cropY * crop}px ${cropX * crop}px round 5px)`
					: "";
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 16 + x * 12) * (1 - flat)}deg) rotateX(${(y * -10 - depth * 8) * (1 - flat)}deg) rotateZ(${(jitter * 3.5 + side * 2 - intro * 19) * (1 - flat)}deg) scale(${scale})`;
				card.style.opacity = String(
					(1 - far * 0.4) * (1 - intro) * Math.max(0, 1 - flat * far * 6),
				);

				card.style.filter =
					far > 0
						? `blur(${((far ** 2 * 1.6) / ringScale).toFixed(2)}px) saturate(${(1 - far * 0.25).toFixed(2)})`
						: "none";
			}
		}
		function requestDraw() {
			if (visible && !frame) frame = requestAnimationFrame(draw);
		}
		function resize() {
			width = root.clientWidth;
			height = root.clientHeight;
			phone = width < 700 || height > width * 1.1;
			radius = width * (phone ? (renderer ? 1.12 : 1.23) : 0.44);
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
					w,
					h: w / aspect,
					cropX: (w - stripWidth) / 2,
					cropY: (w / aspect - stripHeight) / 2,
					ringScale: (size * (photos[i][2] ? 1 : 0.64)) / w,
				};
			}
			renderer?.resize(width, height);
			requestDraw();
		}
		const fallback = () => {
			renderer?.dispose();
			renderer = undefined;
			canvas.hidden = true;
			resize();
		};
		function leave() {
			targetX = 0;
			targetY = 0;
		}
		function down(e: PointerEvent) {
			if (!e.isPrimary || e.button !== 0 || reduced.matches) return;
			press = e;
			previous = e.clientX;
			stamp = e.timeStamp;
			dragged = false;
			releaseSpeed = 0;
			requestDraw();
		}
		function move(e: PointerEvent) {
			if (!e.isPrimary) return;
			targetX = e.clientX / width - 0.5;
			const top = root.getBoundingClientRect().top;
			targetY = (e.clientY - top) / height - 0.5;
			if (press?.pointerId !== e.pointerId) return;
			if (!dragged && Math.abs(e.clientX - press.clientX) < 5) return;
			dragged = true;
			root.setPointerCapture(e.pointerId);
			const dragRadius = radius * (1 - flat) + (stripStep / step) * flat;
			const delta =
				((e.clientX - previous) / dragRadius) *
				(press.clientY < top + height / 2 ? -1 : 1);
			drag += delta;
			const ms = Math.max(1, e.timeStamp - stamp);
			const speed = 7 * Math.tanh((delta * 1700) / (7 * ms));
			releaseSpeed += (speed - releaseSpeed) * (1 - Math.exp(-ms / 42));
			previous = e.clientX;
			stamp = e.timeStamp;
			requestDraw();
		}
		function up(e: PointerEvent) {
			if (e.pointerId !== press?.pointerId) return;
			press = null;
			if (e.pointerType === "touch") leave();
			velocity =
				e.type === "pointercancel" || freeze.current || reduced.matches
					? 0
					: releaseSpeed * Math.exp(-(e.timeStamp - stamp) / 75);
			requestDraw();
		}
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) {
				last = 0;
				requestDraw();
			} else {
				cancelAnimationFrame(frame);
				frame = 0;
			}
		});
		observer.observe(root);
		canvas.addEventListener("webglcontextlost", fallback);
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
			observer.disconnect();
			canvas.removeEventListener("webglcontextlost", fallback);
			renderer?.dispose();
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
				ref={wash}
				data-room="dusk"
				className="absolute inset-0 motion-safe:transition-colors duration-[950ms]"
				style={{ backgroundColor: photos[0][3] }}
			>
				<div
					ref={bounce}
					style={{ backgroundColor: photos[count - 1][3] }}
					className="absolute inset-0 [mask-image:radial-gradient(ellipse_100%_80%_at_90%_100%,black,transparent)] motion-safe:transition-colors duration-[1150ms]"
				/>
				<div className="orbit-place absolute inset-0" />
				<div className="orbit-light absolute inset-0" />
			</div>
			<div
				ref={scene}
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none perspective-[1000px] isolate"
			>
				<canvas
					inert
					className="absolute inset-0 size-full pointer-events-none"
				/>
				{photos.map(([id, label]) => (
					<OrbitPhoto
						key={id}
						photo={id}
						alt={label}
						draggable={false}
						className="absolute top-1/2 left-1/2 max-w-none rounded-[5px] pointer-events-none opacity-0"
						onError={(e) => {
							e.currentTarget.style.display = "none";
						}}
					/>
				))}
			</div>
		</>
	);
}
