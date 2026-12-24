import { Pause, Play } from "lucide-react";
import { cubicBezier } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { FEELS, chosen } from "./feels";

// WebP id, description, width in the ring, and the part of the photo shown
// there (left, top, right and bottom, as shares). Five strong photos are large,
// with a small, a medium and a small one between each pair.
const photos = [
	[10, "Boat party", 1.25, [0, 0.08, 1, 0.92]],
	[7, "Talking across the table", 0.48, [0.3, 0.35, 1, 0.85]],
	[27, "Pizza and board games at Harvey", 0.75, [0, 0.27, 1, 0.92]],
	[11, "Dinner by the wine shelves", 0.4, [0, 0.3, 0.5, 1]],
	[15, "Friends on the rooftop", 1.2, [0.05, 0.2, 1, 0.78]],
	[14, "Making pasta", 0.42, [0.6, 0.08, 1, 0.72]],
	[9, "Dinner with Cory Levy", 0.9, [0.04, 0.2, 0.96, 0.66]],
	[34, "By the Statue of Liberty", 0.36, [0.3, 0, 0.78, 0.92]],
	[32, "Builders Cup", 1.05, [0.13, 0, 0.93, 0.92]],
	[2, "Dinner by candlelight", 0.38, [0, 0.55, 0.5, 1]],
	[28, "Stripe dinner", 0.8, [0, 0.1, 1, 0.95]],
	[16, "Rooftop mixer", 0.62, [0, 0.38, 1, 0.72]],
	[1, "Poker night", 0.98, [0.1, 0.07, 1, 0.61]],
	[13, "Sidewalk dinner", 0.42, [0.22, 0.28, 0.95, 0.95]],
	[5, "Friends at dinner", 0.8, [0, 0.46, 1, 0.86]],
	[26, "Dinner with M13", 0.5, [0.05, 0.4, 1, 0.95]],
	[33, "Rooftop social", 1.25, [0.04, 0.12, 0.96, 0.85]],
	[29, "Dinner with Lerer Hippeau", 0.55, [0, 0.28, 1, 0.75]],
	[19, "Builders Cup team", 0.6, [0.1, 0.3, 0.9, 0.9]],
] as const;
const count = photos.length;
const step = (2 * Math.PI) / count;

// Each print takes as much of the ring as it is wide, so the gaps are even.
const GAP = 0.19;
const around = photos.reduce((sum, [, , wide]) => sum + wide + GAP, 0);
let taken = -photos[0][2] / 2;
const places = photos.map(([, , wide]) => {
	const middle = taken + wide / 2;
	taken += wide + GAP;
	return (middle / around) * 2 * Math.PI;
});

// The prints arrive from a slightly wider ring, a little way back along it.
const ARRIVAL = 2.4;
const settle = cubicBezier(0.07, 0.73, 0.25, 0.96);

// Only a fast pointer moves the ring. Speeds are in screens a second, averaged
// so that a small, quick movement doesn't count either.
const SLOW = 1.1;
const FAST = 1.8;
const AVERAGE = 0.1;

/** Eases toward a goal without ever passing it. */
type Spring = { at: number; speed: number };
function pull(spring: Spring, goal: number, dt: number, stiffness: number) {
	const gap = spring.at - goal;
	const push = spring.speed + stiffness * gap;
	const fade = Math.exp(-stiffness * dt);
	spring.at = goal + (gap + push * dt) * fade;
	spring.speed = (spring.speed - stiffness * push * dt) * fade;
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
		const cards = Array.from(root.querySelectorAll("div"));
		const images = Array.from(root.querySelectorAll("img"));
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let width = 0;
		let height = 0;
		let phone = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let arrived = 0;
		let ready = false;
		// The air: distance pushed since the last frame, then its smoothed speed.
		const push = { x: 0, y: 0 };
		const air = { x: 0, y: 0 };
		let from: { x: number; y: number } | null = null;
		let scrolled = scrollY;
		const touch = matchMedia("(hover: none)");
		const lean = { x: { at: 0, speed: 0 }, y: { at: 0, speed: 0 } };
		const opened = { at: 0, speed: 0 };
		const arrivals = cards.map(() => ({ shown: 0, loaded: false }));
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
			w: number;
			h: number;
			/** Left, top, right and bottom insets, in the ring and in the strip. */
			ring: number[];
			strip: number[];
			ringScale: number;
		}[] = [];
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
				if (ready) arrived += dt;
				// Let the idle motor slow down independently of a throw.
				drift += ((press ? 0 : 0.082) - drift) * ease(press ? 22 : 4);
				phase += dt * drift;
				const friction = press ? 26 : 2.4;
				drag += (velocity * ease(friction)) / friction;
				velocity *= Math.exp(-friction * dt);
				if (dt) react(dt);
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
			const rise = height * 0.287;
			const leaning = `rotateX(${-lean.y.at * (1 - flat)}deg) rotateY(${lean.x.at * (1 - flat)}deg)`;
			for (const [i, card] of cards.entries()) {
				const place = places[i] * (1 - flat) + i * step * flat;
				const target = place + rotation;
				// Increase spacing on the tight turns without disturbing the strip.
				const angle = phone
					? target
					: target - 0.08 * Math.sin(2 * target) * (1 - flat);
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				const far = Math.max(0, -depth);
				const jitter = Math.sin(i * 8.2);
				const z = depth * 0.22 * (1 - flat);
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = 1 - z;
				const out = 1 + 0.26 * away;
				const dx = side * radius * (out + 0.09 * wide) + width * 0.003 * jitter;
				const dy =
					depth * rise * (out + (phone ? 0.1 : 0.24) * wide) +
					height * (0.008 * jitter - 0.017 * side);
				const stripX = (Math.atan2(side, depth) / step) * stripStep;
				const mix = flat * Math.max(0, 1 - 2 * far);
				const px = dx * (1 - mix) + stripX * mix;
				const py = dy * (1 - mix) + height * 0.31 * mix;
				const hidden =
					Math.abs(px) > width / 2 + stripStep || flat * far >= 1 / 6;
				if (card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const { w, h, ring, strip, ringScale } = prints[i];
				const growth = (1 - flat) * (1 - 0.39 * side ** 2) * ringScale + flat;
				// Recrop only as the prints grow, so the visible edges glide together.
				const crop = flat / growth;
				const [l, t, r, b] = ring.map((v, n) => v + (strip[n] - v) * crop);
				const corner = 5 / ringScale + (5 - 5 / ringScale) * flat;
				images[i].style.clipPath =
					`inset(${t}px ${r}px ${b}px ${l}px round ${corner}px)`;
				const middle = `${(l + w - r) / 2}px`;
				const center = `${(t + h - b) / 2}px`;
				card.style.transformOrigin = `${middle} ${center}`;
				card.style.transform = `translate(-${middle},-${center}) ${leaning} translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${side * 16 * (1 - flat)}deg) rotateX(${depth * -8 * (1 - flat)}deg) rotateZ(${(jitter * 3.5 + side * 2) * (1 - flat)}deg) scale(${growth})`;
				card.style.opacity = String(
					(1 - far * 0.4) *
						(frozen ? 1 : arrivals[i].shown) *
						Math.max(0, 1 - flat * far * 6),
				);
				card.style.filter =
					far > 0
						? `blur(${((far ** 2 * 1.6) / ringScale).toFixed(2)}px) saturate(${(1 - far * 0.25).toFixed(2)})`
						: "none";
			}
		}
		/** Everything here moves the ring as a whole, never one photo. */
		function react(dt: number) {
			const feel = FEELS[chosen.feel];
			root.style.cursor = feel.toss === null ? "auto" : "";
			// On a phone the page's own scroll is the push.
			if (touch.matches) push.y -= scrollY - scrolled;
			const pressing = touch.matches && scrollY !== scrolled;
			scrolled = scrollY;
			const screen = Math.max(width, height);
			const smooth = 1 - Math.exp(-dt / AVERAGE);
			air.x += (push.x / dt / screen - air.x) * smooth;
			air.y += (push.y / dt / screen - air.y) * smooth;
			push.x = 0;
			push.y = 0;
			const speed = Math.hypot(air.x, air.y);
			const force = Math.tanh(Math.max(0, speed - SLOW) / FAST);
			const wx = force && (air.x / speed) * force;
			const wy = force && (air.y / speed) * force;
			// Pushing near the front turns it with you, behind it the other way, so
			// circles stir it. The middle counts as front, which is nearer.
			const reach = (v: number) => Math.max(-1, Math.min(1, v));
			const armX = pressing ? 1 : feel.stir ? reach(targetX * 2.2) : 0;
			const armY = pressing ? 0 : feel.stir ? reach(targetY * 2.6 + 0.5) : 1;
			const spin = press ? 0 : feel.spin * (armY * wx - armX * wy);
			velocity += (spin - velocity) * (1 - Math.exp(-8 * force ** 2 * dt));
			const stiffness = feel.reach ? 2 : 5;
			pull(lean.x, feel.gust * wx + feel.reach * 2 * targetX, dt, stiffness);
			pull(lean.y, feel.gust * wy + feel.reach * 2 * targetY, dt, stiffness);
			pull(opened, feel.open * force ** 1.5, dt, 5);
			for (const arrival of arrivals)
				if (ready && arrival.loaded)
					arrival.shown = Math.min(1, arrival.shown + dt / 0.4);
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
				const image = images[i];
				const aspect = image.naturalWidth / image.naturalHeight || 1;
				const w = Math.max(stripWidth, stripHeight * aspect);
				const h = w / aspect;
				card.style.width = `${w}px`;
				const [, , wide, [l, t, r, b]] = photos[i];
				const cropX = (w - stripWidth) / 2;
				const cropY = (h - stripHeight) / 2;
				prints[i] = {
					w,
					h,
					ring: [l * w, t * h, (1 - r) * w, (1 - b) * h],
					strip: [cropX, cropY, cropX, cropY],
					ringScale: (size * wide) / (w * (r - l)),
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
			if (FEELS[chosen.feel].toss === null) return;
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
					: releaseSpeed *
						(FEELS[chosen.feel].toss ?? 0) *
						Math.exp(-(e.timeStamp - stamp) / 75);
			requestDraw();
		}
		// Arrive together. Any print slower than this fades in where it belongs.
		const loaded = images.map((image, i) =>
			image.decode().then(
				() => {
					arrivals[i].loaded = true;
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
					<div
						key={id}
						className="absolute top-1/2 left-1/2 pointer-events-none opacity-0"
					>
						<img
							draggable={false}
							className="w-full max-w-none"
							src={`/orbit/${id}.webp`}
							alt={label}
							onError={(e) => {
								e.currentTarget.style.display = "none";
							}}
						/>
					</div>
				))}
			</div>
		</>
	);
}
