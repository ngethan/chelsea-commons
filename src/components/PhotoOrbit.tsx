import { Pause, Play } from "lucide-react";
import { cubicBezier } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { INKS, type Impression, type Print, createPress } from "./press";

// Photos keep their own color. The contrast is in how big they are and how close
// they are cropped, with a few solid blocks of ink among them.
type Item = {
	/** Width in the ring, as a share of the ring's own unit of size. */
	width: number;
} & (
	| {
			/** Name in public/orbit. */
			photo: number;
			label: string;
			/** Left, top, right and bottom of the part shown, as shares. */
			crop: readonly [number, number, number, number];
	  }
	| {
			ink: (typeof INKS)[number];
			/** Height as a share of width. */
			tall: number;
	  }
);
const items: readonly Item[] = [
	{ photo: 10, label: "Boat party", width: 1.42, crop: [0, 0.14, 1, 0.92] },
	{ photo: 14, label: "Making pasta", width: 0.66, crop: [0, 0.02, 1, 0.72] },
	{
		photo: 15,
		label: "Friends on the rooftop",
		width: 1,
		crop: [0.05, 0.2, 1, 0.78],
	},
	{ ink: "black", width: 0.42, tall: 1 },
	{ photo: 1, label: "Poker night", width: 0.98, crop: [0.1, 0.02, 1, 0.62] },
	{
		photo: 34,
		label: "By the Statue of Liberty",
		width: 0.6,
		crop: [0.3, 0.1, 0.95, 0.75],
	},
	{
		photo: 5,
		label: "Friends at dinner",
		width: 1.2,
		crop: [0, 0.46, 1, 0.8],
	},
	{
		photo: 11,
		label: "Dinner by the wine shelves",
		width: 0.56,
		crop: [0, 0.3, 0.5, 1],
	},
	{ photo: 16, label: "Rooftop mixer", width: 1.25, crop: [0, 0.38, 1, 0.72] },
	{ ink: "blue", width: 0.72, tall: 1.15 },
	{
		photo: 7,
		label: "Talking across the table",
		width: 0.76,
		crop: [0.3, 0.28, 1, 0.85],
	},
	{
		photo: 27,
		label: "Pizza and board games at Harvey",
		width: 1.25,
		crop: [0, 0.28, 1, 0.8],
	},
	{
		photo: 26,
		label: "Dinner with M13",
		width: 0.56,
		crop: [0.05, 0.4, 1, 0.95],
	},
	{ photo: 32, label: "Builders Cup", width: 1.3, crop: [0.05, 0, 0.95, 0.8] },
	{
		photo: 2,
		label: "Dinner by candlelight",
		width: 0.6,
		crop: [0, 0.55, 0.5, 1],
	},
	{
		photo: 9,
		label: "Dinner with Cory Levy",
		width: 1.1,
		crop: [0, 0.22, 1, 0.62],
	},
	{ ink: "red", width: 0.9, tall: 0.26 },
	{
		photo: 13,
		label: "Sidewalk dinner",
		width: 0.62,
		crop: [0.22, 0.28, 0.95, 0.95],
	},
	{
		photo: 19,
		label: "Builders Cup team",
		width: 1,
		crop: [0.08, 0.3, 0.85, 0.9],
	},
	{ photo: 33, label: "Rooftop social", width: 0.7, crop: [0, 0.1, 1, 0.62] },
	{ photo: 28, label: "Stripe dinner", width: 1.4, crop: [0, 0.08, 1, 0.95] },
	{
		photo: 29,
		label: "Dinner with Lerer Hippeau",
		width: 0.62,
		crop: [0, 0.28, 1, 0.75],
	},
];
const photos = items.flatMap((item) => ("photo" in item ? [item] : []));

// Every item takes room to match its width, in the ring and in the strip.
const GAP = 0.25;
const around = items.reduce((sum, item) => sum + item.width + GAP, 0);
const places = items.map(
	(item, i) =>
		(items.slice(0, i).reduce((sum, { width }) => sum + width + GAP, 0) +
			(item.width - items[0].width) / 2) *
		((2 * Math.PI) / around),
);

// The photos arrive from a slightly wider ring, a little way back along it.
const ARRIVAL = 2.4;
const settle = cubicBezier(0.07, 0.73, 0.25, 0.96);
/** How far each ink of the headline slips for every radian a second. */
const SLIP = [0.05, -0.034, 0];

// Moving the pointer pushes air at the ring. Speeds are in hero widths a second.
const FAST = 1.8;
/** Radians a second the ring turns when the air pushes as hard as it can. */
const TOP_SPIN = 2.2;

// The opening. Three plates are pulled so close that they are only shapes, a few
// frames each. Then the page backs away and they turn out to be the headline.
const PULL = 0.24;
const INK_FPS = 12;
const PULLED = 0.8;
const BACK = 1.25;
const CLOSE = 11;
/** Longest wait for photos, in seconds. The ink keeps redrawing meanwhile. */
const PATIENCE = 0.8;
/** How much faster the rest plays once somebody scrolls, taps or presses a key. */
const HURRY = 7;
const backAway = cubicBezier(0.76, 0, 0.12, 1);
// How far each plate sits off the headline, in headline widths, and the direction
// it is pulled. Always square to the page.
const PLATES = [
	{ x: 0.17, y: 0, pull: [1, 0] },
	{ x: -0.09, y: 0, pull: [-1, 0] },
	{ x: 0, y: 0.08, pull: [0, -1] },
] as const;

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
	const [restored, setRestored] = useState(0);
	const freeze = useRef(false);
	const redraw = useRef<() => void>(null);
	useEffect(() => {
		freeze.current = paused;
		redraw.current?.();
	}, [paused]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs again on a restored canvas
	useEffect(() => {
		if (!scene.current) return;
		const root = scene.current;
		redraw.current = requestDraw;
		const canvas = root.querySelector("canvas");
		const printer = canvas && createPress(canvas);
		const page = document.documentElement;
		if (!canvas || !printer) {
			delete page.dataset.opening;
			return;
		}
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
		const slips = INKS.map(() => ({ at: 0, speed: 0 }));
		const headline = root.parentElement?.style;
		const words =
			root.parentElement?.querySelector<HTMLElement>("[data-words]");
		// Set before the page first paints, on the first visit only.
		let opening =
			page.dataset.opening && words && !reduced.matches && scrollY < 1
				? {
						clock: 0,
						waited: 0,
						// Somebody may have scrolled or tapped before this script arrived.
						haste: "hurry" in page.dataset ? HURRY : 1,
						x: 0,
						y: 0,
						width: 0,
						height: 0,
					}
				: null;
		if (!opening) delete page.dataset.opening;
		function finish() {
			opening = null;
			delete page.dataset.opening;
		}
		function hurry() {
			if (opening) opening.haste = HURRY;
		}
		const impatient = ["wheel", "touchstart", "pointerdown", "keydown"];
		for (const type of impatient)
			window.addEventListener(type, hurry, { passive: true });
		// How far each print has slid along the ring, and out from it.
		const swings = items.map(() => ({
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
		let strip = { length: 0, height: 0 };
		let flat = 0;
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
			if (opening && still) finish();
			// 1 while the plates are pulled, 0 once the page has backed away.
			let near = 0;
			const impressions: Impression[] = [];
			if (opening) {
				if (!opening.width) return;
				opening.clock += dt * opening.haste;
				if (opening.clock > PULLED && !ready && opening.waited < PATIENCE) {
					opening.waited += dt * opening.haste;
					opening.clock = PULLED;
				}
				near =
					1 - backAway(Math.min(1, Math.max(0, opening.clock - PULLED) / BACK));
				if (near < 0.12) page.dataset.opening = "back";
				const scale = CLOSE ** near;
				const tick = Math.floor((opening.clock + opening.waited) * INK_FPS);
				for (const [ink, plate] of PLATES.entries()) {
					const pulled = Math.floor((opening.clock - ink * PULL) * INK_FPS);
					if (pulled < 0) continue;
					const reach =
						(plate.pull[0] ? width : height) * ([-0.2, 0.2][pulled] ?? 2);
					const off = near * opening.width * scale;
					impressions.push({
						ink,
						x: opening.x + plate.x * off,
						// Two lines meet in the middle, so bring the first one there.
						y: opening.y + (plate.y + (phone ? 0 : 0.075)) * off,
						z: 0,
						turn: [0, 0, 0],
						width: opening.width * scale,
						height: opening.height * scale,
						opacity: 1,
						close: Math.min(1, (scale - 1) / 2.5),
						pull: [...plate.pull, reach],
						redraw: opening.waited ? tick : Math.min(pulled, 2),
					});
				}
				if (!near) finish();
			}
			const zoom = CLOSE ** near;
			if (!frozen) {
				elapsed += dt;
				if (ready && near < 0.75) arrived += dt * (opening?.haste ?? 1);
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
			const rotation = phase + flat * 0.28 - 1.2 * away;
			const stripGap = (GAP / around) * strip.length;
			const rise = height * 0.28;
			// Leaning up draws the ring in toward the headline, so lean less.
			const lift = Math.max(y, y * 0.4);
			const prints: Print[] = [];
			for (const [i, item] of items.entries()) {
				const swing = swings[i];
				const photo = "photo" in item ? cards[photos.indexOf(item)] : null;
				if (photo && !swing.loaded) continue;
				const slide = swing.along.at * (1 - flat);
				const target = places[i] + rotation + (slide * size) / radius;
				// Spread the tight turns too, without disturbing the strip.
				// Perspective makes the front prints larger, so they need more of the ring.
				const angle =
					target +
					(0.24 * Math.sin(target) -
						(phone ? 0 : 0.06) * Math.sin(2 * target)) *
						(1 - flat);
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				const far = Math.max(0, -depth);
				const jitter = Math.sin(i * 8.2 + elapsed * 0.52);
				const z = depth * 0.22 * (1 - flat);
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = (1 - z) * zoom;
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
				const stripX = (Math.atan2(side, depth) / (2 * Math.PI)) * strip.length;
				const mix = flat * Math.max(0, 1 - 2 * far);
				const px = dx * (1 - mix) + stripX * mix;
				const py = dy * (1 - mix) + height * 0.31 * mix;
				const shrink = 1 - 0.52 * side ** 2;
				const ringWidth = item.width * size * shrink;
				const stripWidth =
					(item.width / around) * strip.length + (GAP / around) * strip.length;
				const w = ringWidth * (1 - flat) + (stripWidth - stripGap) * flat;
				if (Math.abs(px) * zoom > width / 2 + w * zoom || flat * far >= 1 / 6)
					continue;
				const placed = {
					x: px * distance,
					y: py * distance,
					z: z * 1000,
					turn: [
						(y * -0.17 - depth * 0.14 - tilt.y.at * 0.16) * (1 - flat),
						(side * 0.28 + x * 0.21 + tilt.x.at * 0.19) * (1 - flat),
						(jitter * 0.06 + side * 0.035 + slide * 0.24) * (1 - flat),
					],
					width: w * zoom,
					height: w * zoom,
					opacity: (frozen ? 1 : swing.shown) * Math.max(0, 1 - flat * far * 6),
				} as const;
				if ("ink" in item) {
					prints.push({
						...placed,
						sheet: i,
						height:
							(ringWidth * item.tall * (1 - flat) + strip.height * flat) * zoom,
						crop: [0, 0, 1, 1],
						dry: true,
					});
					continue;
				}
				if (!photo) continue;
				const aspect = photo.naturalWidth / photo.naturalHeight;
				const [left, top, right, bottom] = item.crop;
				const ringHeight =
					(ringWidth * (bottom - top)) / ((right - left) * aspect);
				const h = ringHeight * (1 - flat) + strip.height * flat;
				// In the strip a photo shows as much of itself as its frame allows.
				const whole = Math.min(
					1,
					(stripWidth - stripGap) / strip.height / aspect,
				);
				const share = (right - left) * (1 - flat) + whole * flat;
				const tall = Math.min(1, (share * aspect * h) / w);
				const keep = (middle: number, part: number) =>
					Math.max(0, Math.min(1 - part, middle - part / 2));
				const cropX = keep((left + right) / 2, share);
				const cropY = keep((top + bottom) / 2, tall);
				prints.push({
					...placed,
					sheet: i,
					dry: false,
					height: h * zoom,
					opacity: placed.opacity * (1 - far * 0.15),
					crop: [cropX, cropY, cropX + share, cropY + tall],
				});
			}
			prints.sort((a, b) => a.z - b.z);
			printer?.draw(prints, impressions, width, height);
			for (const [i, ink] of INKS.entries())
				headline?.setProperty(
					`--slip-${ink}`,
					`${(slips[i].at * (1 - flat) * radius).toFixed(1)}px`,
				);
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
			for (const [i, slip] of slips.entries())
				pull(slip, SLIP[i] * velocity, dt, 9, 0.45);
			for (const [i, swing] of swings.entries()) {
				const angle = places[i] + phase;
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				// The front swings furthest, and no two prints quite together.
				const loose = 0.2 + 0.35 * (1 + depth);
				const stiffness = 5.6 + ((i * 7) % 5) * 0.3;
				pull(swing.along, loose * (wx * depth - wy * side), dt, stiffness, 0.4);
				pull(swing.out, loose * (wx * side + wy * depth), dt, stiffness, 0.4);
				if (ready && (swing.loaded || "ink" in items[i]))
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
			radius = width * (phone ? 1.5 : 0.44);
			size = phone
				? Math.min(width * 0.35, height * 0.163)
				: Math.min(width * 0.104, height * 0.185);
			const stripHeight = Math.min(
				width * (phone ? 0.46 : 0.19),
				height * 0.3,
				320,
			);
			strip = { length: around * stripHeight * 0.92, height: stripHeight };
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
			const dragRadius =
				radius * (1 - flat) + (strip.length / (2 * Math.PI)) * flat;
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
		// Loading one a frame keeps the opening moving on a slow phone.
		let turn = Promise.resolve();
		const loaded = cards.map((card, i) =>
			card.decode().then(
				() => {
					turn = turn.then(
						() =>
							new Promise((done) =>
								requestAnimationFrame(() => {
									const at = items.indexOf(photos[i]);
									printer.load(at, card);
									swings[at].loaded = true;
									requestDraw();
									done();
								}),
							),
					);
					return turn;
				},
				() => {},
			),
		);
		for (const [i, item] of items.entries())
			if ("ink" in item) printer.solid(i, INKS.indexOf(item.ink));
		const tooth = new Image();
		tooth.src = "/print/tooth.webp";
		loaded.push(
			tooth.decode().then(
				() => printer.paper(tooth),
				() => {},
			),
		);
		Promise.all([
			tooth.decode().catch(() => {}),
			words &&
				document.fonts.load(`500 100px ${getComputedStyle(words).fontFamily}`),
		]).then(() => {
			const cut = opening && words && printer.cut(words);
			if (!opening) return;
			if (!cut) return finish();
			sessionStorage.setItem("opened", "1");
			const box = root.getBoundingClientRect();
			opening.x = cut.left + cut.width / 2 - box.left - box.width / 2;
			opening.y = cut.top + cut.height / 2 - box.top - box.height / 2;
			opening.width = cut.width;
			opening.height = cut.height;
			last = 0;
			requestDraw();
		});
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
		// Phones drop the canvas of a page left in the background. Set it up again.
		const lost = (e: Event) => e.preventDefault();
		const back = () => setRestored((times) => times + 1);
		canvas.addEventListener("webglcontextlost", lost);
		canvas.addEventListener("webglcontextrestored", back);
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
			finish();
			for (const type of impatient) window.removeEventListener(type, hurry);
			canvas.removeEventListener("webglcontextlost", lost);
			canvas.removeEventListener("webglcontextrestored", back);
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
	}, [restored]);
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
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none isolate"
			>
				<canvas className="absolute inset-0 size-full pointer-events-none" />
				{photos.map(({ photo, label }) => (
					<img
						key={photo}
						className="sr-only"
						src={`/orbit/${photo}.webp`}
						alt={label}
					/>
				))}
			</div>
		</>
	);
}
