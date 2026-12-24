import { Pause, Play } from "lucide-react";
import { cubicBezier } from "motion/react";
import { useEffect, useRef, useState } from "react";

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

// The prints arrive from a slightly wider ring, a little way back along it.
const ARRIVAL = 2.4;
const settle = cubicBezier(0.07, 0.73, 0.25, 0.96);

// Moving the pointer pushes air at the ring. Speeds are in hero widths a second.
const FAST = 1.8;
/** Radians a second the ring turns when the air pushes as hard as it can. */
const TOP_SPIN = 2.2;

/** A damped spring, stepped finely so 60 and 120 Hz screens feel the same. */
type Spring = { at: number; speed: number };
function pull(
	spring: Spring,
	goal: number,
	dt: number,
	stiffness: number,
	damping: number,
) {
	const steps = Math.ceil(dt * 240);
	const h = dt / steps;
	for (let n = 0; n < steps; n++) {
		spring.speed +=
			h *
			(stiffness ** 2 * (goal - spring.at) -
				2 * damping * stiffness * spring.speed);
		spring.at += h * spring.speed;
	}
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
		const cards = Array.from(root.querySelectorAll("img"));
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let width = 0;
		let height = 0;
		let phone = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let elapsed = 0;
		let arrived = 0;
		let ready = false;
		// The air: distance pushed since the last frame, then its smoothed speed.
		const push = { x: 0, y: 0 };
		const air = { x: 0, y: 0 };
		let from: { x: number; y: number } | null = null;
		let scrolled = scrollY;
		const touch = matchMedia("(hover: none)");
		const tilt = { x: { at: 0, speed: 0 }, y: { at: 0, speed: 0 } };
		const opened = { at: 0, speed: 0 };
		// How far each print has slid along the ring, and out from it.
		const swings = cards.map(() => ({
			along: { at: 0, speed: 0 },
			out: { at: 0, speed: 0 },
			shown: 0,
			loaded: false,
		}));
		let phase = 0;
		let velocity = 0;
		let releaseSpeed = 0;
		let drift = 0.082;
		let drag = 0;
		let scroll = 0;
		let radius = 0;
		let size = 0;
		let stripStep = 0;
		let flat = 0;
		const prints: {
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
			scroll += (goal - scroll) * ease(14);
			if (Math.abs(goal - scroll) < 0.0001 || still) scroll = goal;
			if (still) arrived = ARRIVAL;
			if (!frozen) {
				elapsed += dt;
				if (ready) arrived += dt;
				// Let the idle motor slow down independently of a throw.
				drift += ((press ? 0 : 0.082) - drift) * ease(press ? 22 : 4);
				phase += dt * drift;
				x += (targetX - x) * ease(4);
				y += (targetY - y) * ease(4);
				const friction = press ? 26 : 3.2;
				drag += (velocity * ease(friction)) / friction;
				velocity *= Math.exp(-friction * dt);
				if (dt) blow(dt);
			}
			// Carry the last few pixels of a swipe through release.
			const follow = frozen ? drag : drag * ease(32);
			phase += follow;
			drag -= follow;
			if (!frozen || scroll !== goal) requestDraw();
			// Straighten the front arc into a contact strip as the headline leaves.
			const lined = Math.min(1, scroll / 0.56);
			flat = lined * lined * (3 - 2 * lined);
			root.parentElement?.style.setProperty(
				"--cue",
				String(Math.max(0, 1 - scroll * 6)),
			);
			root.parentElement?.style.setProperty(
				"--cue-visibility",
				scroll >= 1 / 6 ? "hidden" : "visible",
			);
			// Arrive on one curve that ends in the idle drift.
			const away = (1 - settle(Math.min(1, arrived / ARRIVAL))) * (1 - flat);
			const wide = Math.max(0, opened.at) * (1 - flat);
			const rotation = phase + flat * 0.28 - 0.9 * away;
			const rise = height * 0.28;
			// Leaning up draws the ring in toward the headline, so lean less.
			const lift = Math.max(y, y * 0.4);
			for (const [i, card] of cards.entries()) {
				const swing = swings[i];
				const slide = swing.along.at * (1 - flat);
				const target = i * step + rotation + (slide * size) / radius;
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
				// Only ever outward, so no push can put a print over the headline.
				const out = 1 + 0.26 * away;
				const thrown =
					0.5 *
					size *
					(swing.out.at + Math.hypot(swing.out.at, 0.05)) *
					(1 - flat);
				const dx =
					side * (radius * (out + 0.09 * wide) + thrown) +
					width * (0.003 * jitter + x * 0.024 * depth);
				const dy =
					depth * (rise * (out + (phone ? 0.1 : 0.24) * wide) + thrown) +
					height * (0.008 * jitter - 0.017 * side + lift * 0.03 * depth);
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
				// Crop only as the prints grow, so the visible edges glide together.
				const crop = flat / growth;
				card.style.clipPath = flat
					? `inset(${cropY * crop}px ${cropX * crop}px round 5px)`
					: "";
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 16 + x * 12 + tilt.x.at * 11) * (1 - flat)}deg) rotateX(${(y * -10 - depth * 8 - tilt.y.at * 9) * (1 - flat)}deg) rotateZ(${(jitter * 3.5 + side * 2 + slide * 14) * (1 - flat)}deg) scale(${growth})`;
				card.style.opacity = String(
					(1 - far * 0.4) *
						(frozen ? 1 : swing.shown) *
						Math.max(0, 1 - flat * far * 6),
				);
				card.style.filter =
					far > 0
						? `blur(${((far ** 2 * 1.6) / ringScale).toFixed(2)}px) saturate(${(1 - far * 0.25).toFixed(2)})`
						: "none";
			}
		}
		function blow(dt: number) {
			// On a phone the page's own scroll is the push.
			if (touch.matches) push.y -= scrollY - scrolled;
			const pressing = touch.matches && scrollY !== scrolled;
			scrolled = scrollY;
			const smooth = 1 - Math.exp(-dt / 0.05);
			air.x += (push.x / dt / width - air.x) * smooth;
			air.y += (push.y / dt / width - air.y) * smooth;
			push.x = 0;
			push.y = 0;
			const speed = Math.hypot(air.x, air.y);
			const force = Math.tanh(speed / FAST);
			const wx = speed ? (air.x / speed) * force : 0;
			const wy = speed ? (air.y / speed) * force : 0;
			// Pushing near the front turns it with you, behind it the other way, so
			// circles stir it. The middle counts as front, which is nearer.
			const reach = (v: number) => Math.max(-1, Math.min(1, v));
			const armX = pressing ? 1 : reach(targetX * 2.2);
			const armY = pressing ? 0 : reach(targetY * 2.6 + 0.5);
			const spin = press ? 0 : TOP_SPIN * (armY * wx - armX * wy);
			velocity +=
				(spin - velocity) * (press ? 0 : 1 - Math.exp(-8 * force ** 2 * dt));
			pull(tilt.x, wx, dt, 6, 0.6);
			pull(tilt.y, wy, dt, 6, 0.6);
			pull(opened, force ** 1.5, dt, 9, 0.7);
			for (const [i, swing] of swings.entries()) {
				const angle = i * step + phase;
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				// The front swings furthest, and no two prints quite together.
				const loose = 0.2 + 0.35 * (1 + depth);
				const stiffness = 5.6 + ((i * 7) % 5) * 0.3;
				pull(swing.along, loose * (wx * depth - wy * side), dt, stiffness, 0.4);
				pull(swing.out, loose * (wx * side + wy * depth), dt, stiffness, 0.4);
				if (ready && swing.loaded)
					swing.shown = Math.min(1, swing.shown + dt / 0.4);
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
			size = phone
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
			from = null;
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
			// Coming back into the window is not a flick.
			if (from) {
				push.x += e.clientX - from.x;
				push.y += e.clientY - from.y;
			}
			from = { x: e.clientX, y: e.clientY };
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
			if (e.pointerType !== "mouse") from = null;
			press = null;
			velocity =
				e.type === "pointercancel" || freeze.current || reduced.matches
					? 0
					: releaseSpeed * Math.exp(-(e.timeStamp - stamp) / 75);
			requestDraw();
		}
		// Arrive together. Any print slower than this fades in where it belongs.
		const loaded = cards.map((card, i) =>
			card.decode().then(
				() => {
					swings[i].loaded = true;
				},
				() => {},
			),
		);
		const patience = new Promise((done) => setTimeout(done, 3000));
		Promise.race([Promise.all(loaded), patience]).then(() => {
			ready = true;
			requestDraw();
		});
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) {
				// Time and scrolling that passed out of sight are not a push.
				last = 0;
				scrolled = scrollY;
				requestDraw();
			} else {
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
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none perspective-[1000px] isolate"
			>
				{photos.map(([id, label]) => (
					<img
						key={id}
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
