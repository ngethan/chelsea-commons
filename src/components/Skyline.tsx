import { Pause, Play } from "lucide-react";
import { cubicBezier } from "motion/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import city from "./skyline.json";

// Sizes are in city units: one unit is one pixel on a 1440 by 900 screen.
// `scripts/skyline.py` cuts the photos from the same file.
const { bleed: BLEED, photos, lots: LOTS } = city;
type Building = (typeof LOTS)[number]["buildings"][number];
const WEST = Math.min(...LOTS.map((lot) => lot.x));
const EAST = Math.max(...LOTS.map((lot) => lot.x + lot.w));

const heightOf = (building: Building) =>
	Math.max(...building.tiers.map(([, , top]) => top));

/** The building's silhouette, cut out of its photo. */
function outline({ photo, at, tiers }: Building) {
	const { w, h } = photos[photo as keyof typeof photos];
	const point = (x: number, y: number) =>
		`${((x + at) / w) * 100}% ${((h - y) / (h + BLEED)) * 100}%`;
	const west: string[] = [];
	const east: string[] = [];
	let floor = -BLEED;
	for (const [left, right, top] of tiers) {
		west.push(point(left, floor), point(left, top));
		east.unshift(point(right, top), point(right, floor));
		floor = top;
	}
	return `polygon(${[...west, ...east].join()})`;
}

// Fast off the ground, then a long, heavy stop. Nothing overshoots.
const rise = cubicBezier(0.3, 0, 0.04, 1);
const sink = cubicBezier(0.69, 0, 0.92, 0.06);
const drop = cubicBezier(0.6, 0, 0.9, 0.5);

// Seconds from the first black line, which styles.css draws.
const WAVE_AT = 0.35;
// Then from the first building to rise.
const WAVE = 0.5;
const LAND_AT = 1.2;
/** How far the photos can lift before their lower edge would show. */
const LIFT = 32;
/** How many buildings may be away from the drawn skyline at once. */
const MOST_CHANGED = { wide: 3, tall: 2 };

type Move = {
	from: number;
	to: number;
	start: number;
	length: number;
	ease: (t: number) => number;
};

export function Skyline() {
	const scene = useRef<HTMLElement>(null);
	const [paused, setPaused] = useState(false);
	const [open, setOpen] = useState(false);
	const held = useRef(false);
	useEffect(() => {
		held.current = paused;
	}, [paused]);

	useEffect(() => {
		const root = scene.current;
		const street = root?.querySelector<HTMLElement>("[data-street]");
		const ground = root?.querySelector<HTMLElement>("[data-ground]");
		if (!root || !street || !ground) return;
		const words = Array.from(root.querySelectorAll<HTMLElement>("[data-word]"));
		const headline = root.querySelector("h1");
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const lots = LOTS.map((lot, i) => ({
			middle: lot.x + lot.w / 2,
			reach: lot.w / 2,
			showing: 0,
			lift: 0,
			speed: 0,
			buildings: lot.buildings.map((building, n) => ({
				img: street.children[i].children[n] as HTMLImageElement,
				height: heightOf(building),
				// 0 stands, 1 is under the street.
				down: 1,
				move: null as Move | null,
			})),
		}));
		type Standing = (typeof lots)[number]["buildings"][number];

		let width = 0;
		let height = 0;
		let unit = 1;
		let middle = 0;
		let above = 0;
		let roams = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let time = 0;
		let rate = 1;
		let ready = false;
		let opened = false;
		let landed = false;
		let opening = Number.POSITIVE_INFINITY;
		let gone = 0;
		let pointer: number | null = null;
		// Where the street has been swiped to, in units, and how fast it is going.
		let walk = 0;
		let pace = 0;
		let press: { id: number; x: number; at: number } | null = null;
		let nextChange = Number.POSITIVE_INFINITY;
		let turn = 0;
		const changed: number[] = [];

		const across = (x: number) =>
			((x - middle - walk) * unit) / Math.max(1, width) + 0.5;

		function start(b: Standing, to: number, at: number, length: number) {
			const ease = to ? sink : rise;
			b.move = { from: b.down, to, start: at, length, ease };
		}
		/** Taller buildings take longer. */
		const climb = (b: Standing) => 0.85 + b.height / 1800;

		function stand() {
			for (const lot of lots) {
				lot.buildings[lot.showing].down = 0;
				lot.buildings[lot.showing].move = null;
			}
			landed = true;
			finish();
		}
		function finish() {
			opened = true;
			rate = 1;
			nextChange = time + 1.1;
			try {
				sessionStorage.setItem("skyline", "open");
			} catch {}
			for (const type of SKIPS) window.removeEventListener(type, skip);
			setOpen(true);
		}
		function skip() {
			rate = 5;
		}
		/** Sends one building down and brings another photo up in its place. */
		function change() {
			nextChange = time + 2.3;
			const back =
				changed.length >= (roams ? MOST_CHANGED.tall : MOST_CHANGED.wide)
					? changed.shift()
					: undefined;
			let index = back;
			for (let n = 0; index === undefined && n < lots.length; n++) {
				turn = (turn + 5) % lots.length;
				const f = across(lots[turn].middle);
				if (
					lots[turn].buildings.length > 1 &&
					!changed.includes(turn) &&
					f > 0 &&
					f < 1
				)
					index = turn;
			}
			if (index === undefined) return;
			if (back === undefined) changed.push(index);
			const lot = lots[index];
			start(lot.buildings[lot.showing], 1, time, 0.7);
			lot.showing = 1 - lot.showing;
			const next = lot.buildings[lot.showing];
			start(next, 0, time + 0.68, climb(next));
		}

		function draw(now: number) {
			frame = 0;
			if (!root || !street || !ground) return;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			const still = reduced.matches;
			if (still && !opened) stand();
			time += dt * rate;
			if (ready && opening === Number.POSITIVE_INFINITY) {
				// The street draws itself from the first paint, before this script runs.
				const drawn = Number(ground.getAnimations()[0]?.currentTime ?? 1000);
				opening = time + Math.max(0, WAVE_AT - drawn / 1000);
				for (const lot of lots) {
					const f = Math.max(0, Math.min(1, across(lot.middle)));
					const b = lot.buildings[0];
					start(b, 0, opening + f * WAVE, climb(b));
				}
			}
			// The headline falls into the gap, its lower line first.
			const since = time - opening - LAND_AT;
			for (const [i, word] of words.entries()) {
				const t = opened ? 1 : (since + 0.42 - (i ? 0 : 0.1)) / 0.42;
				const fall = 1 - drop(Math.max(0, Math.min(1, t)));
				word.style.transform = fall
					? `translate3d(0,${-above * fall}px,0)`
					: "";
				word.style.opacity = "1";
			}
			if (!landed && since >= 0) {
				landed = true;
				// Its weight pushes the low blocks under it down for a moment.
				for (const lot of lots) {
					const near = 1 - Math.abs(across(lot.middle) - 0.5) / 0.42;
					if (near > 0) lot.speed = -520 * Math.sqrt(near);
				}
			}
			if (!opened && since > 0.75) finish();
			if (opened && !still && !held.current && !press && time >= nextChange)
				change();

			const goal = still
				? 0
				: Math.max(0, Math.min(1, -root.getBoundingClientRect().top / height));
			gone += (goal - gone) * (1 - Math.exp(-14 * dt));
			if (Math.abs(goal - gone) < 0.0005) gone = goal;

			if (!press && pace) {
				walk += pace * dt;
				pace *= Math.exp(-3.4 * dt);
				if (Math.abs(pace) < 4) pace = 0;
			}
			const half = width / 2 / unit;
			walk = roams
				? Math.max(WEST + half - middle, Math.min(EAST - half - middle, walk))
				: 0;
			street.style.transform = walk ? `translate3d(${-walk * unit}px,0,0)` : "";

			const at =
				pointer === null ? null : (pointer - width / 2) / unit + middle + walk;
			for (const lot of lots) {
				const f = Math.max(0, Math.min(1, across(lot.middle)));
				// As you leave, the city goes down behind the street in the same order.
				const left = Math.max(0, Math.min(1, (gone - 0.44 - 0.14 * f) / 0.32));
				const away = left * left * (3 - 2 * left);
				const near =
					at === null ? 0 : Math.max(0, Math.abs(at - lot.middle) - lot.reach);
				const want =
					at === null || still || !opened
						? 0
						: LIFT * Math.exp(-((near / 95) ** 2));
				// Critically damped, and the taller the building the more it weighs.
				const stiff = 11 - lot.buildings[lot.showing].height / 130;
				const steps = Math.ceil(dt * 240);
				for (let n = 0; n < steps; n++) {
					const h = dt / steps;
					lot.speed +=
						h * (stiff ** 2 * (want - lot.lift) - 2 * stiff * lot.speed);
					lot.lift += h * lot.speed;
				}
				for (const b of lot.buildings) {
					if (b.move && time >= b.move.start) {
						const { from, to, start, length, ease } = b.move;
						const t = Math.min(1, (time - start) / length);
						b.down = from + (to - from) * ease(t);
						if (t === 1) b.move = null;
					}
					const down = 1 - (1 - b.down) * (1 - away);
					const y = down * (b.height + BLEED) - lot.lift * (1 - down);
					b.img.style.visibility = down < 1 ? "visible" : "hidden";
					b.img.style.transform = `translate3d(0,${(y * unit).toFixed(2)}px,0)`;
				}
			}
			if (!still) request();
		}
		function request() {
			if (visible && !frame) frame = requestAnimationFrame(draw);
		}

		function resize() {
			if (!root || !street) return;
			width = root.clientWidth;
			height = root.clientHeight;
			const style = getComputedStyle(root);
			middle = Number(style.getPropertyValue("--middle"));
			roams = style.getPropertyValue("--roams").trim() === "1";
			unit = street.children[0].getBoundingClientRect().width / LOTS[0].w;
			if (headline) above = headline.offsetTop + headline.offsetHeight * 1.2;
			request();
		}
		function down(e: PointerEvent) {
			if (e.pointerType === "mouse" || !e.isPrimary) return;
			pointer = e.clientX;
			press = { id: e.pointerId, x: e.clientX, at: e.timeStamp };
			pace = 0;
		}
		function move(e: PointerEvent) {
			if (!e.isPrimary) return;
			pointer = e.clientX;
			if (press?.id !== e.pointerId) return;
			const by = (press.x - e.clientX) / unit;
			const ms = Math.max(1, e.timeStamp - press.at);
			if (roams) {
				walk += by;
				pace += ((by * 1000) / ms - pace) * (1 - Math.exp(-ms / 50));
			}
			press = { id: e.pointerId, x: e.clientX, at: e.timeStamp };
		}
		function up(e: PointerEvent) {
			if (press?.id !== e.pointerId) return;
			// A finger that stopped before lifting leaves the street where it is.
			if (e.type === "pointercancel" || e.timeStamp - press.at > 80) pace = 0;
			pace = Math.max(-1600, Math.min(1600, pace));
			press = null;
			pointer = null;
		}
		function leave() {
			pointer = null;
		}

		// If the page's own fallback has already shown the city, leave it standing.
		const late = getComputedStyle(words[0]).opacity === "1";
		root.dataset.live = "";
		let seen = false;
		try {
			seen = sessionStorage.getItem("skyline") === "open";
		} catch {}
		if (seen) rate = 2.4;
		if (late || scrollY > 0) stand();
		else
			for (const type of SKIPS)
				window.addEventListener(type, skip, { passive: true });
		const patience = new Promise((done) => setTimeout(done, 2500));
		const loading = lots.map((lot) =>
			lot.buildings[0].img.decode().catch(() => {}),
		);
		Promise.race([Promise.all(loading), patience]).then(() => {
			ready = true;
		});

		const watching = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			last = 0;
			cancelAnimationFrame(frame);
			frame = 0;
			request();
		});
		watching.observe(root);
		const sizing = new ResizeObserver(resize);
		sizing.observe(root);
		resize();
		root.addEventListener("pointerdown", down);
		root.addEventListener("pointermove", move);
		root.addEventListener("pointerleave", leave);
		window.addEventListener("pointerup", up);
		window.addEventListener("pointercancel", up);
		reduced.addEventListener("change", request);
		return () => {
			cancelAnimationFrame(frame);
			watching.disconnect();
			sizing.disconnect();
			for (const type of SKIPS) window.removeEventListener(type, skip);
			root.removeEventListener("pointerdown", down);
			root.removeEventListener("pointermove", move);
			root.removeEventListener("pointerleave", leave);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
			reduced.removeEventListener("change", request);
		};
	}, []);

	return (
		<section ref={scene} className="skyline">
			<div className="absolute inset-x-0 top-0 bottom-[var(--below)] overflow-clip">
				<div data-street className="absolute bottom-0 left-1/2">
					{LOTS.map((lot) => (
						<div
							key={lot.x}
							className="absolute bottom-0"
							style={{ width: units(lot.w) }}
						>
							{lot.buildings.map((building, n) => {
								const { w, h, label } =
									photos[building.photo as keyof typeof photos];
								return (
									<img
										key={building.photo}
										src={
											n === 0 || open
												? `/skyline/${building.photo}.webp`
												: undefined
										}
										alt={label}
										draggable={false}
										decoding="async"
										className="skyline-building"
										data-spare={n > 0 || undefined}
										style={{
											left: `calc((${lot.x - building.at} - var(--middle)) * var(--unit))`,
											bottom: units(-BLEED),
											width: units(w),
											height: units(h + BLEED),
											clipPath: outline(building),
										}}
									/>
								);
							})}
						</div>
					))}
				</div>
			</div>
			<h1 className="skyline-headline pointer-events-none select-none text-center font-medium tracking-[-.045em] leading-[.94]">
				<span data-word className="skyline-word">
					Ambition
				</span>
				<br />
				<span data-word className="skyline-word">
					loves
				</span>{" "}
				<br className="skyline-break" />
				<span data-word className="skyline-word">
					company
				</span>
			</h1>
			<div
				data-ground
				className="skyline-street absolute inset-x-0 bottom-[calc(var(--below)-2px)] h-0.5 bg-black"
			/>
			<p className="absolute inset-x-4 bottom-0 flex h-[calc(var(--below)-2px)] items-center justify-between text-[13px] md:inset-x-10 md:text-sm">
				<span>New York, NY</span>
				<span>San Francisco, CA</span>
			</p>
			<button
				className="absolute z-10 right-5 bottom-20 bg-white p-3 rounded-full motion-reduce:hidden opacity-0 pointer-events-none focus-visible:opacity-100 focus-visible:pointer-events-auto"
				type="button"
				aria-label={paused ? "Play skyline" : "Pause skyline"}
				onClick={() => setPaused(!paused)}
			>
				{paused ? (
					<Play size={14} fill="currentColor" />
				) : (
					<Pause size={14} fill="currentColor" />
				)}
			</button>
		</section>
	);
}

const SKIPS = ["pointerdown", "keydown", "wheel", "touchmove"] as const;

const units = (n: number): CSSProperties["width"] => `calc(${n} * var(--unit))`;
