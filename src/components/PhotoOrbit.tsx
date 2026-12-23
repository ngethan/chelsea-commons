import { Pause, Play } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

// WebP id, description, can lead the foreground, and the ground while it's in
// front. The colors run round the ring as a sunset and back, from the night
// harbor's blue through the pink rooftops to the gold balloons, all light enough
// for the black headline.
const photos = [
	[1, "Poker night", false, "#5ab6ff"],
	[34, "By the Statue of Liberty", true, "#74a8ff"],
	[16, "Rooftop mixer", false, "#8e9fff"],
	[10, "Boat party", true, "#a897ff"],
	[33, "Rooftop social", false, "#c08fff"],
	[29, "Dinner with Lerer Hippeau", false, "#db8bf5"],
	[28, "Stripe dinner", true, "#f48adb"],
	[15, "Friends on the rooftop", false, "#ff8cbc"],
	[14, "Making pasta", true, "#ff8a9a"],
	[7, "Talking across the table", false, "#ff8a78"],
	[11, "Dinner by the wine shelves", true, "#ff9257"],
	[2, "Dinner by candlelight", false, "#ff9c3f"],
	[19, "Builders Cup team", false, "#ffab2c"],
	[32, "Builders Cup", true, "#ffbc22"],
	[26, "Dinner with M13", false, "#ff9f3c"],
	[27, "Pizza and board games at Harvey", true, "#ff8c6a"],
	[5, "Friends at dinner", false, "#ff8bb0"],
	[13, "Sidewalk dinner", true, "#d28cfa"],
	[9, "Dinner with Cory Levy", false, "#8f9eff"],
] as const;
const count = photos.length;
const step = (2 * Math.PI) / count;

// The opening acts out the headline: "Ambition" and one print, everyone rushes
// in, and the release brings the color and uncovers "loves company".
// Seconds from the first arrival; turns are radians.
const GATHER = 0.66;
const SPIN = 4.2;
const SPIN_DOWN = 0.78;
const SETTLED = 5;

/**
 * Picks the full opening (once a day) or the short one, before first paint.
 * Also inlined as text by the root route, so it can't use anything outside it.
 */
export function pickOpening() {
	const root = document.documentElement;
	if (root.dataset.opening) return;
	let full = !matchMedia("(prefers-reduced-motion: reduce)").matches;
	try {
		const seen = Number(localStorage.getItem("cc-opening"));
		if (Date.now() - seen < 864e5) full = false;
	} catch {}
	root.dataset.opening = full ? "full" : "short";
}

/** How far the ring still has to turn: winds up, then coasts down to nothing. */
function spinLeft(t: number) {
	if (t >= GATHER) return SPIN * Math.exp((GATHER - t) / SPIN_DOWN);
	return SPIN + ((SPIN / SPIN_DOWN) * GATHER * (1 - (t / GATHER) ** 3)) / 3;
}

/** 0 while gathered, 1 on the orbit, just past 1 as the ring takes a breath. */
function release(t: number) {
	const s = Math.max(0, t - GATHER);
	return 1 - Math.exp(-4 * s) * (Math.cos(3 * s) + (4 / 3) * Math.sin(3 * s));
}

export function PhotoOrbit() {
	const scene = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const ground = useRef<HTMLDivElement>(null);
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
		const full =
			document.documentElement.dataset.opening === "full" && scrollY < 1;
		// The short opening joins the same gesture partway through the release.
		let t = full ? 0 : GATHER + 0.4;
		let ready = false;
		let centerY = 0;
		let aside = 0;
		let phase = 0;
		let velocity = 0;
		let releaseSpeed = 0;
		let drift = 0;
		let drag = 0;
		let scroll = 0;
		let radius = 0;
		let size = 0;
		let reach = 0;
		let stripStep = 0;
		let flat = 0;
		const prints: {
			w: number;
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
			if (still) t = SETTLED;
			if (!frozen) {
				elapsed += dt;
				if (ready || scroll > 0.01) t += dt;
				// Let the idle motor slow down independently of a throw.
				const motor = press || t < GATHER ? 0 : 0.082;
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
			if (full && t >= GATHER - 0.06) uncover();
			// Photos late, words already out: wait and gather below them instead.
			if (full && !t && Number(words?.currentTime) > wordsDelay)
				aside += (1 - aside) * ease(5);
			// The pile covers the headline, then leaves it standing in the middle.
			root.style.zIndex = full && t > 0 && t < GATHER + 1.4 ? "1" : "";
			// Scrolling hands everything over to the strip, wherever the opening is.
			const open = release(t) + (1 - release(t)) * flat;
			const spin = spinLeft(t) * (1 - flat);
			const rush = Math.min(1, spin / SPIN);
			// The ring swells toward the viewer as it lets go.
			const s = Math.max(0, t - GATHER) / 0.3;
			const swell = 0.22 * (s * Math.exp(1 - s)) ** 2 * (1 - flat);
			const fade = full ? 1 : Math.min(1, (t - GATHER - 0.4) / 0.5);
			const rotation = phase + flat * 0.28 - spin;
			const rise = height * 0.28;
			const gatherY = centerY + (rise - centerY) * aside;
			const front = (((-rotation / step) % count) + count) % count;
			const here = Math.floor(front);
			if (ground.current) {
				const next = photos[(here + 1) % count][3];
				ground.current.style.backgroundColor = `color-mix(in oklch, ${photos[here][3]}, ${next} ${Math.round((front - here) * 100)}%)`;
				// The color bursts out from under the pile, just ahead of the prints.
				const burst = full ? release(t * 1.5 - GATHER * 0.5) : 1;
				ground.current.style.clipPath =
					burst < 0.98
						? `circle(${burst * reach * 1.4}px at 50% calc(50% + ${gatherY}px))`
						: "none";
			}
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
				const z = depth * 0.22 * (1 - flat) * open;
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = 1 - z;
				const dx = side * radius + width * (0.003 * jitter + x * 0.032 * depth);
				const dy =
					depth * rise +
					height * (0.008 * jitter - 0.017 * side + y * 0.03 * depth);
				const stripX = (Math.atan2(side, depth) / step) * stripStep;
				const mix = flat * Math.max(0, 1 - 2 * far);
				// Arrivals snowball: one, a couple, then everyone at once.
				const order = ((i * 7) % count) / count;
				const late = Math.max(
					0,
					1 - Math.max(0, t - 0.36 * order ** 0.5) / 0.44,
				);
				const away = i ? late ** 3 * reach * (1 - flat) : 0;
				const huddle = i ? size * (0.55 + 0.45 * ((i * 5) % 3)) : 0;
				const gx = side * (huddle * (phone ? 0.7 : 1.15) + away);
				const gy = gatherY + depth * (huddle * (phone ? 0.6 : 0.24) + away);
				const px = gx + (dx * (1 - mix) + stripX * mix - gx) * open;
				const py = gy + (dy * (1 - mix) + height * 0.31 * mix - gy) * open;
				const hidden =
					t > GATHER &&
					(Math.abs(px) > width / 2 + stripStep || flat * far >= 1 / 6);
				if (card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const { ringScale, cropX, cropY, w } = prints[i];
				const growth = (1 - flat) * (1 - 0.39 * side ** 2) * ringScale + flat;
				const small = (size * (i ? 0.8 : 0.64)) / w;
				const scale = (small + (growth - small) * open) * (1 + swell);
				// Crop only as the prints grow, so the visible edges glide together.
				const crop = flat / growth;
				const lean =
					(1 - open) * (i ? ((i * 11) % 25) - 12 : -4) - rush * open * 14;
				card.style.clipPath = flat
					? `inset(${cropY * crop}px ${cropX * crop}px round 5px)`
					: "";
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 16 + x * 12) * (1 - flat) * open}deg) rotateX(${(y * -10 - depth * 8) * (1 - flat) * open}deg) rotateZ(${(jitter * 3.5 + side * 2) * (1 - flat) * open + lean}deg) scale(${scale})`;
				card.style.opacity = String(
					(1 - far * 0.4 * open) * fade * Math.max(0, 1 - flat * far * 6),
				);
				const haze = far * (1 - rush) * open;
				card.style.filter =
					haze > 0
						? `blur(${((haze ** 2 * 1.6) / ringScale).toFixed(2)}px) saturate(${(1 - haze * 0.25).toFixed(2)})`
						: "none";
			}
		}
		// Runs from first paint, and uncovers the words by itself if photos are late.
		const words = document.querySelector(".orbit-company")?.getAnimations()[0];
		const wordsDelay = words?.effect?.getTiming().delay ?? 0;
		function uncover() {
			if (words && Number(words.currentTime) < wordsDelay)
				words.currentTime = wordsDelay;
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
					w,
					cropX: (w - stripWidth) / 2,
					cropY: (w / aspect - stripHeight) / 2,
					ringScale: (size * (photos[i][2] ? 1 : 0.64)) / w,
				};
			}
			reach = Math.hypot(width, height) / 2 + size;
			// Gather where "loves company" will be.
			const headline = root.parentElement?.querySelector("h1");
			centerY = headline
				? 0.7 * Number.parseFloat(getComputedStyle(headline).fontSize)
				: 0;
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
		const alone = new Promise((done) =>
			setTimeout(done, full ? 450 - Number(words?.currentTime ?? 0) : 0),
		);
		const loaded = Promise.allSettled(cards.map((card) => card.decode()));
		const patience = new Promise((done) => setTimeout(done, 4000));
		Promise.all([alone, Promise.race([loaded, patience])]).then(() => {
			ready = true;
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
				ref={ground}
				className="orbit-ground pointer-events-none absolute inset-0"
				style={{ backgroundColor: photos[0][3] }}
			/>
			<div
				ref={scene}
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none perspective-[1000px] isolate"
			>
				{photos.map(([id, label], i) => (
					<img
						key={id}
						draggable={false}
						fetchPriority={i ? undefined : "high"}
						className="orbit-print absolute top-1/2 left-1/2 max-w-none rounded-[5px] pointer-events-none opacity-0"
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
