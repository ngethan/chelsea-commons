import { Pause, Play } from "lucide-react";
import { cubicBezier } from "motion/react";
import { useEffect, useRef, useState } from "react";
import rowPhotos from "../data/row-photos.json";
import { type Bench, type Push, benchOf, span, squeeze } from "../lib/bench";
import {
	finishOpening,
	hurryOpening,
	isOpening,
	startCrowd,
} from "../lib/opening";

// Left to right, so that turns (a step of 11) take in daylight, color and a big group early.
const ORDER = [
	"liberty",
	"lerer",
	"m13",
	"six",
	"harvey",
	"stripes",
	"poker",
	"desk",
	"long",
	"shelves",
	"boat",
	"jerseys",
	"table",
	"friends",
	"ramp",
	"sunset",
	"sidewalk",
	"stripe",
	"pasta",
	"laptops",
	"flash",
	"round",
	"skyline",
	"rooftop",
	"wine",
];
// A phone fits fewer, so it keeps the ones that read well small.
const PHONE = new Set([
	"poker",
	"shelves",
	"rooftop",
	"stripe",
	"skyline",
	"table",
	"boat",
	"stripes",
	"flash",
	"laptops",
	"six",
	"ramp",
	"m13",
	"lerer",
]);
// Stands alone in the middle until the rest push in.
const FIRST = "table";
const { most, thinnest, photos } = rowPhotos;

// Widths wished for, in row heights. Differences are the point: no two alike.
const SIZES = [0.72, 1.2, 0.3, 0.95, 0.5, 1.1, 0.2, 0.8, 0.4];
const SLIVER = 0.062;
const PHONE_SLIVER = 0.045;
const GAP = 3;
const AIR = 1;

// Wished for under the pointer. More than fits, because the rest press back.
const HELD = 1.5;

// The opening, in seconds: one photo alone, then everybody.
const ALONE = 0.45;
const CROWD = 1.5;
const arrive = cubicBezier(0.3, 0, 0.05, 1);
// Between one photo taking its turn and the next, most of it stillness.
const TURN = 2.7;
// How long a photo stays open after the pointer has gone by.
const LINGER = 0.2;

function middleAt(middles: number[], width: number) {
	const along = (Math.sqrt(width / most) - thinnest) / (1 - thinnest);
	const at = Math.max(0, Math.min(1, along)) * (middles.length - 1);
	const n = Math.min(Math.floor(at), middles.length - 2);
	return middles[n] + (middles[n + 1] - middles[n]) * (at - n);
}

/** Everybody in one row. Room for one more is made by squeezing the rest. */
export function PhotoBench({ className }: { className?: string }) {
	const canvas = useRef<HTMLCanvasElement>(null);
	const [paused, setPaused] = useState(false);
	const freeze = useRef(false);
	const wake = useRef<() => void>(null);
	useEffect(() => {
		freeze.current = paused;
		wake.current?.();
	}, [paused]);

	useEffect(() => {
		const surface = canvas.current;
		const pen = surface?.getContext("2d");
		if (!surface || !pen) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		// shortcut: who is in the row is set once, so a window dragged across this width keeps its people.
		const phone = innerWidth < 700;
		const people = ORDER.filter((name) => !phone || PHONE.has(name)).map(
			(name) => {
				const photo = photos.find((p) => p.name === name);
				if (!photo) throw new Error(`No photo called ${name}`);
				return { ...photo, image: new Image(), here: false, held: 0 };
			},
		);
		const alone = people.findIndex((p) => p.name === FIRST);
		const sharp = surface.clientHeight * devicePixelRatio > 700;

		let bench: Bench | null = null;
		let width = 0;
		let height = 0;
		let scale = 1;
		let frame = 0;
		let last = 0;
		let visible = false;
		let ready = false;
		let opening = isOpening() && !reduced.matches;
		let clock = 0;
		let crowded = !opening;
		let hurry = false;
		let sinceTurn = 0;
		// Whose turn it is to be open, oldest first.
		let turns: { who: number; size: number }[] = [];
		let taken = 0;
		const pointer = { x: 0, speed: 0, moved: 0, inside: false };

		function openCount() {
			const each = height * (phone ? 0.3 : 0.45);
			const slivers = people.length * height * SLIVER * 0.75;
			return Math.max(3, Math.round((width - slivers) / each));
		}
		/** Far from the last one, and in the end everybody: the step shares no factor with the row. */
		function next() {
			const who = (alone + taken * (phone ? 5 : 11)) % people.length;
			return { who, size: SIZES[taken++ % SIZES.length] };
		}
		function wish(i: number) {
			const person = people[i];
			if (!person.here) return 0;
			const open = turns.find((turn) => turn.who === i);
			let size = phone ? PHONE_SLIVER : SLIVER;
			if (open) size = open.size * (phone ? 0.75 : 1);
			// Everybody else gives way to whoever is being passed.
			if (pointer.inside && open) size *= 0.6;
			if (person.held > 0) return HELD * Math.min(person.ratio, 1.2) * height;
			// A small file goes soft when it is big, so it never opens all the way.
			if (person.image.naturalHeight < height * scale * 0.75)
				size = Math.min(size, 0.5);
			return Math.min(size, person.ratio) * height;
		}
		function settleWishes(dt: number) {
			if (!bench) return;
			for (let i = 0; i < people.length; i++) {
				const n = seat(i);
				const goal = wish(i);
				const rate = goal > bench.wants[n] ? 9 : 4.5;
				bench.wants[n] += (goal - bench.wants[n]) * (1 - Math.exp(-rate * dt));
			}
		}
		function build() {
			const gaps = people.slice(1).map(() => GAP);
			bench = benchOf(
				0,
				width,
				people.map((_, i) => wish(i)),
				gaps,
			);
		}
		/** One photo in the middle, everybody else waiting past the edges, and air between. */
		function buildAlone() {
			const wants = people.map((_, i) => wish(i));
			const own = Math.min(0.72, people[alone].ratio) * height;
			wants.splice(alone, 1, AIR, own, AIR);
			const thick = people.slice(1).map(() => GAP);
			thick.splice(alone, 0, 0, 0);
			bench = benchOf(0, width, wants, thick);
			const place = (i: number, x: number, way: 1 | -1) => {
				if (!bench) return x;
				bench.at[i] = x + (way * thick[i]) / 2;
				return x + way * thick[i];
			};
			place(alone, width / 2 - own / 2, -1);
			place(alone + 1, width / 2 + own / 2, 1);
			let x = 0;
			for (let i = alone - 1; i >= 0; i--) x = place(i, x, -1) - wants[i];
			bench.left = x;
			x = width;
			for (let i = alone + 2; i < thick.length; i++)
				x = place(i, x, 1) + wants[i + 1];
			bench.right = x;
		}
		/** Everybody has met, so the air between them goes. */
		function closeRanks() {
			if (!bench) return;
			bench.wants.splice(alone + 2, 1);
			bench.wants.splice(alone, 1);
			for (const list of [bench.thick, bench.at, bench.speed])
				list.splice(alone, 2);
		}
		/** Where a person's photo is among the row's parts. */
		function seat(i: number) {
			if (!opening || i < alone) return i;
			return i === alone ? i + 1 : i + 2;
		}
		let from = { left: 0, right: 0 };

		function draw() {
			if (!bench || !pen) return;
			pen.setTransform(scale, 0, 0, scale, 0, 0);
			pen.clearRect(0, 0, width, height);
			for (const [i, person] of people.entries()) {
				if (!person.here) continue;
				const [start, end] = span(bench, seat(i));
				const w = end - start;
				if (w < 0.5 || end < 0 || start > width) continue;
				// Past its own edges a photo would have to grow, so it only does then.
				const zoom = Math.max(1, w / height / person.ratio);
				const part = w / height / zoom;
				const half = part / 2;
				const middle = Math.max(
					half,
					Math.min(person.ratio - half, middleAt(person.middles, part)),
				);
				const { image } = person;
				const unit = image.naturalHeight;
				const tall = unit / zoom;
				pen.drawImage(
					image,
					(middle - half) * unit,
					(unit - tall) / 2,
					part * unit,
					tall,
					start,
					0,
					w,
					height,
				);
			}
		}

		function tick(now: number) {
			frame = 0;
			if (!bench || !visible) return;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			if (reduced.matches || !ready) return;
			clock += hurry ? dt * 5 : dt;
			let walls = { left: 0, right: width };
			let push: Push | undefined;
			if (opening) {
				if (!crowded) {
					if (clock < ALONE && !hurry) return again();
					crowded = true;
					clock = 0;
					if (!hurry) startCrowd();
				}
				const along = arrive(Math.min(1, clock / CROWD));
				walls = {
					left: from.left * (1 - along),
					right: width + (from.right - width) * (1 - along),
				};
				if (clock >= CROWD) {
					opening = false;
					closeRanks();
					finishOpening();
				}
			} else if (!freeze.current) {
				sinceTurn += dt;
				if (pointer.inside) {
					sinceTurn = 0;
					const quiet = now - pointer.moved > 60;
					if (quiet) pointer.speed *= Math.exp(-12 * dt);
					push = { x: pointer.x, speed: pointer.speed, reach: height * 0.24 };
					const under = people.findIndex((_, i) => {
						const [start, end] = bench ? span(bench, i) : [0, 0];
						return pointer.x >= start - GAP && pointer.x < end;
					});
					if (under >= 0) people[under].held = LINGER;
				} else if (sinceTurn > TURN) {
					sinceTurn = 0;
					turns = [...turns.slice(1), next()];
				}
			}
			for (const person of people) person.held -= dt;
			settleWishes(dt);
			squeeze(bench, dt, walls, push);
			draw();
			again();
		}
		function again() {
			if (!frame && visible) frame = requestAnimationFrame(tick);
		}
		function skip() {
			if (!opening || hurry) return;
			hurry = true;
			hurryOpening();
		}
		function resize() {
			if (!surface) return;
			const nextWidth = surface.clientWidth;
			const nextHeight = surface.clientHeight;
			if (nextWidth === width && nextHeight === height) return;
			width = nextWidth;
			height = nextHeight;
			scale = Math.min(devicePixelRatio, 2);
			surface.width = Math.round(width * scale);
			surface.height = Math.round(height * scale);
			while (turns.length < openCount()) turns.push(next());
			if (opening && !crowded) {
				buildAlone();
				if (bench) from = { left: bench.left, right: bench.right };
			} else build();
			draw();
			again();
		}
		function move(e: PointerEvent) {
			if (!surface || !e.isPrimary) return;
			const box = surface.getBoundingClientRect();
			const x = e.clientX - box.left;
			if (pointer.inside) {
				const seconds = Math.max((e.timeStamp - pointer.moved) / 1000, 0.004);
				const speed = (x - pointer.x) / seconds;
				pointer.speed += (speed - pointer.speed) * 0.35;
			} else pointer.speed = 0;
			pointer.x = x;
			pointer.moved = e.timeStamp;
			pointer.inside = true;
			again();
		}
		function leave() {
			pointer.inside = false;
			sinceTurn = 0;
		}

		const loaded = people.map((person) => {
			person.image.src = `/row/${person.name}${sharp ? "" : "-s"}.webp`;
			return person.image.decode().then(
				() => {
					// Late is fine: whoever arrives after the rest squeezes in too.
					person.here = true;
					if (reduced.matches) {
						build();
						draw();
					}
				},
				() => {},
			);
		});
		const wait = (ms: number) =>
			new Promise<void>((done) => setTimeout(done, ms));
		let gone = false;
		Promise.race([
			Promise.all([
				loaded[alone],
				Promise.race([Promise.all(loaded), wait(900)]),
			]),
			wait(4000),
		]).then(() => {
			if (gone) return;
			ready = true;
			width = 0;
			resize();
		});
		// The first one stands there as soon as it can.
		loaded[alone].then(() => {
			if (gone || !opening) return;
			width = 0;
			resize();
		});

		const watching = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			last = 0;
			again();
		});
		watching.observe(surface);
		const sizing = new ResizeObserver(resize);
		sizing.observe(surface);
		wake.current = again;
		surface.addEventListener("pointermove", move);
		surface.addEventListener("pointerleave", leave);
		surface.addEventListener("pointercancel", leave);
		const skips = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
		for (const kind of skips)
			window.addEventListener(kind, skip, { passive: true });
		reduced.addEventListener("change", again);
		return () => {
			gone = true;
			wake.current = null;
			cancelAnimationFrame(frame);
			watching.disconnect();
			sizing.disconnect();
			surface.removeEventListener("pointermove", move);
			surface.removeEventListener("pointerleave", leave);
			surface.removeEventListener("pointercancel", leave);
			for (const kind of skips) window.removeEventListener(kind, skip);
			reduced.removeEventListener("change", again);
		};
	}, []);

	return (
		<div className={className}>
			<canvas
				ref={canvas}
				role="img"
				aria-label={`Photos of the community in one row: ${photos.map((p) => p.label).join(", ")}`}
				className="block size-full touch-pan-y touch-pinch-zoom select-none"
			/>
			<noscript>
				<div className="absolute inset-0 flex gap-[3px]">
					{["friends", "flash", "sunset", "poker"].map((name) => (
						<img
							key={name}
							src={`/row/${name}-s.webp`}
							alt={photos.find((p) => p.name === name)?.label}
							className="h-full min-w-0 flex-1 object-cover"
						/>
					))}
				</div>
			</noscript>
			<button
				className="absolute z-10 right-5 bottom-5 bg-white p-3 rounded-full motion-reduce:hidden opacity-0 pointer-events-none focus-visible:opacity-100 focus-visible:pointer-events-auto"
				type="button"
				aria-label={paused ? "Play photos" : "Pause photos"}
				onClick={() => setPaused(!paused)}
			>
				{paused ? (
					<Play size={14} fill="currentColor" />
				) : (
					<Pause size={14} fill="currentColor" />
				)}
			</button>
		</div>
	);
}
