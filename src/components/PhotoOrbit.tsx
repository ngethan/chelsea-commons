import { Pause, Play } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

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

// The opening is a flipbook that turns into film. On a steady beat, prints snap
// into a ring around the headline; each holds three sizes and is never replaced,
// so nothing flashes. When the ring closes it lets go into the smooth orbit.
const BEAT = 0.1;
const SIZES = [0.35, 0.65, 1];
// Slots the ring turns through as it opens. Whole slots, so one starts in front.
const TURN = 3;

/**
 * Picks the full opening (once a day) or the short one, before first paint.
 * Also inlined as text by the root route, so it can't use anything outside it.
 */
export function pickOpening() {
	const root = document.documentElement;
	if (root.dataset.opening) return;
	if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	let full = true;
	try {
		const seen = Number(localStorage.getItem("cc-opening"));
		if (Date.now() - seen < 864e5) full = false;
	} catch {}
	root.dataset.opening = full ? "full" : "short";
}

/** 0 at rest, 1 at rest again: pulls away gently, then takes its time. */
function glide(seconds: number, rate: number) {
	const s = Math.max(0, seconds) * rate;
	return 1 - Math.exp(-s) * (1 + s);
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

	useLayoutEffect(() => {
		pickOpening();
		return () => {
			delete document.documentElement.dataset.opening;
		};
	}, []);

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
		const full = document.documentElement.dataset.opening === "full";
		const perBeat = full ? 2 : 7;
		const letGo = (Math.floor((count - 1) / perBeat) + SIZES.length) * BEAT;
		let t = 0;
		let ready = false;
		let ringX = 0;
		let ringY = 0;
		let phase = 0;
		let velocity = 0;
		let releaseSpeed = 0;
		let drift = 0;
		let drag = 0;
		let scroll = 0;
		let radius = 0;
		let stripStep = 0;
		let flat = 0;
		const prints: {
			heldScale: number;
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
			if (still) t = 60;
			if (!frozen) {
				elapsed += dt;
				if (ready) t += dt;
				// Let the idle motor slow down independently of a throw.
				const motor = press || t < letGo ? 0 : 0.082;
				drift += (motor - drift) * ease(press ? 22 : 4);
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
			// Half a frame of slack keeps every beat the same number of frames.
			const beat = ready || still ? Math.floor((t + 0.008) / BEAT) : -1;
			// Scrolling hands everything over to the strip, wherever the opening is.
			const loose = glide(t - letGo, 2.8);
			const open = loose + (1 - loose) * flat;
			const spin = TURN * step * (1 - glide(t - letGo, 2)) * (1 - flat);
			const rotation = phase + flat * 0.28 - spin;
			const rise = height * 0.28;
			for (const [i, card] of cards.entries()) {
				const target = i * step + rotation;
				// Increase spacing on the tight turns without disturbing the strip.
				const angle = phone
					? target
					: target -
						(0.055 + 0.07 * (1 - open)) * Math.sin(2 * target) * (1 - flat);
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				const far = Math.max(0, -depth);
				const jitter = Math.sin(i * 8.2 + elapsed * 0.52);
				const z = depth * 0.22 * (1 - flat) * open;
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = 1 - z;
				const dx = side * radius + width * (0.003 * jitter + x * 0.032 * depth);
				const dy =
					depth * rise +
					height * (0.008 * jitter - 0.017 * side + y * 0.03 * depth);
				const stripX = (Math.atan2(side, depth) / step) * stripStep;
				const mix = flat * Math.max(0, 1 - 2 * far);
				const gx = side * ringX;
				const gy = depth * ringY;
				const px = gx + (dx * (1 - mix) + stripX * mix - gx) * open;
				const py = gy + (dy * (1 - mix) + height * 0.31 * mix - gy) * open;
				const hidden =
					Math.abs(px) > width / 2 + stripStep || flat * far >= 1 / 6;
				if (card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const { ringScale, heldScale, cropX, cropY } = prints[i];
				const order = (i - TURN + count) % count;
				const age = beat - Math.floor(order / perBeat);
				const snap = SIZES[Math.max(0, Math.min(age, SIZES.length - 1))];
				// Resettles by hand every other beat, then never again.
				const pose = Math.min(beat, letGo / BEAT - 1) >> 1;
				const lean = (((i * 11 + pose * 7) % 13) - 6) * (1 - open);
				const growth = (1 - flat) * (1 - 0.39 * side ** 2) * ringScale + flat;
				const held = heldScale * snap;
				const scale = held + (growth - held) * open;
				// Crop only as the prints grow, so the visible edges glide together.
				const crop = flat / growth;
				card.style.clipPath = flat
					? `inset(${cropY * crop}px ${cropX * crop}px round 5px)`
					: "";
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 16 + x * 12) * (1 - flat) * open}deg) rotateX(${(y * -10 - depth * 8) * (1 - flat) * open}deg) rotateZ(${(jitter * 3.5 + side * 2) * (1 - flat) * open + lean}deg) scale(${scale})`;
				card.style.opacity = String(
					(1 - far * 0.4 * open) *
						(age < 0 ? flat : 1) *
						Math.max(0, 1 - flat * far * 6),
				);
				const haze = far * open;
				card.style.filter =
					haze > 0
						? `blur(${((haze ** 2 * 1.6) / ringScale).toFixed(2)}px) saturate(${(1 - haze * 0.25).toFixed(2)})`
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
			radius = width * (phone ? 1.23 : 0.44);
			const size = phone
				? Math.min(width * 0.35, height * 0.163)
				: Math.min(width * 0.112, height * 0.195);
			const small = size * (phone ? 0.37 : 0.62);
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
					// Equal areas, so no shape stands out in the first ring.
					heldScale: (small * Math.sqrt(aspect / 1.2)) / w,
					cropX: (w - stripWidth) / 2,
					cropY: (w / aspect - stripHeight) / 2,
					ringScale: (size * (photos[i][2] ? 1 : 0.64)) / w,
				};
			}
			// The first ring stands just clear of the headline, inside the screen.
			const line = root.parentElement?.querySelector("h1");
			ringX = Math.min(
				(line?.offsetWidth ?? 0) * 0.66 + small,
				width / 2 - small * 0.6,
			);
			ringY = Math.max(
				(line?.offsetHeight ?? 0) / 2 + small,
				height * (phone ? 0.27 : 0.2),
			);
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
		const loaded = Promise.allSettled(cards.map((card) => card.decode()));
		const patience = new Promise((done) => setTimeout(done, 3000));
		Promise.race([loaded, patience]).then(() => {
			if (redraw.current !== requestDraw) return;
			ready = true;
			// The headline's one smooth push, against the steps.
			for (const push of root.parentElement
				?.querySelector("h1")
				?.getAnimations() ?? [])
				push.play();
			try {
				if (full) localStorage.setItem("cc-opening", String(Date.now()));
			} catch {}
			requestDraw();
		});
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
