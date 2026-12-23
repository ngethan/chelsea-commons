import { Pause, Play } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";

// To add a photo, put it in public/orbit and give it a line here: file,
// description, width over height, then the point (across, down) that has to
// stay in view when a gap crops it. Neighbors should be close in brightness.
const photos = [
	[10, "Boat party", 1.5, 0.52, 0.42],
	[1, "Poker night", 0.75, 0.5, 0.26],
	[14, "Making pasta", 1.79, 0.7, 0.32],
	[5, "Friends at dinner", 0.98, 0.42, 0.57],
	[28, "Stripe dinner", 1.5, 0.3, 0.45],
	[32, "Builders Cup", 1.5, 0.45, 0.29],
	[15, "Friends on the rooftop", 0.99, 0.5, 0.42],
	[33, "Rooftop social", 1.49, 0.42, 0.38],
	[16, "Rooftop mixer", 0.98, 0.5, 0.52],
	[26, "Dinner with M13", 0.99, 0.78, 0.6],
	[29, "Dinner with Lerer Hippeau", 1, 0.85, 0.42],
	[7, "Talking across the table", 0.98, 0.78, 0.6],
	[9, "Dinner with Cory Levy", 1.33, 0.75, 0.38],
	[27, "Pizza and board games at Harvey", 1.5, 0.45, 0.45],
	[2, "Dinner by candlelight", 0.97, 0.3, 0.68],
	[11, "Dinner by the wine shelves", 1.33, 0.25, 0.52],
	[19, "Builders Cup team", 0.96, 0.45, 0.55],
	[13, "Sidewalk dinner", 1.33, 0.36, 0.46],
	[34, "By the Statue of Liberty", 1.5, 0.64, 0.4],
] as const;

// Where each word rests along its row, from 0 (left) to 1 (right). The photos
// take the space on either side, so every row always reaches both margins.
const WIDE = {
	ambition: [0, 0.5, 1, 0.5],
	loves: [0.5, 0.3, 0.7],
	company: [1, 0.5, 0, 0.5],
};
const TALL = {
	ambition: [0],
	loves: [0, 1],
	upper: [0.62, 0.38],
	lower: [0.36, 0.6],
	company: [0],
};

const CUT = 420;
const HOLD = 2800;
// Spring for the words: quick, with one small overshoot.
const STIFFNESS = 120;
const DAMPING = 15;

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);

type Slot = { photo: number; from: number; left: number; right: number };
type Row = {
	el: HTMLElement;
	word: HTMLElement | null;
	stops: number[];
	stop: number;
	top: number;
	height: number;
	wordWidth: number;
	slack: number;
	rest: number;
	x: number;
	speed: number;
	slots: [Slot, Slot];
};

export function PhotoLine() {
	const section = useRef<HTMLElement>(null);
	const [live, setLive] = useState(false);
	const [paused, setPaused] = useState(false);
	const pause = useRef(false);
	const resume = useRef<() => void>(null);

	useEffect(() => {
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const update = () => setLive(!reduced.matches);
		update();
		reduced.addEventListener("change", update);
		return () => reduced.removeEventListener("change", update);
	}, []);

	useEffect(() => {
		pause.current = paused;
		resume.current?.();
	}, [paused]);

	useEffect(() => {
		if (!live || !section.current) return;
		const root = section.current;
		const title = root.querySelector("h1") as HTMLElement;
		const page = title.parentElement as HTMLElement;
		const images = Array.from(root.querySelectorAll<HTMLElement>("li img"));
		const portrait = matchMedia("(max-aspect-ratio: 1/1)");

		let rows: Row[] = [];
		let order: Row[] = [];
		let homes: { x: number; y: number; w: number; h: number }[] = [];
		let left = 0;
		let width = 0;
		let height = 0;
		let gap = 0;
		let decks = [-1, -1];
		let beat = 0;
		// Set while scrolling: which slot each photo pours from, and its turn.
		let pour: { slot: Slot; row: Row; turn: number }[] | null = null;
		let scroll = 0;
		let started = 0;
		let visible = false;
		let frame = 0;
		let last = 0;
		let timer = 0;

		const showing = () =>
			rows.flatMap((row) => row.slots.map((slot) => slot.photo));
		// Each side of the page keeps to the photos that end up below it, so on
		// scroll they fall past the words instead of across them.
		const sideOf = (i: number) =>
			homes[i].x + homes[i].w / 2 > left + width / 2 ? 1 : 0;
		function deal(side: number) {
			const used = showing();
			const queue = photos
				.map((_, i) => (decks[side] + 1 + i) % photos.length)
				.filter((i) => !used.includes(i));
			decks[side] = queue.find((i) => sideOf(i) === side) ?? queue[0];
			return decks[side];
		}
		function build() {
			const stops: Record<string, number[]> = portrait.matches ? TALL : WIDE;
			rows = [];
			decks = [-1, -1];
			beat = 0;
			pour = null;
			for (const name of Object.keys(stops)) {
				const el = root.querySelector(`[data-row="${name}"]`) as HTMLElement;
				const slot = () => ({ photo: -1, from: 0, left: 0, right: 0 });
				rows.push({
					el,
					word: el.querySelector("span"),
					stops: stops[name],
					stop: 0,
					top: 0,
					height: 0,
					wordWidth: 0,
					slack: 0,
					rest: 0,
					x: 0,
					speed: 0,
					slots: [slot(), slot()],
				});
			}
			measure();
			for (const [i, row] of rows.entries()) {
				row.x = row.stops[0] * row.slack;
				for (const [side, slot] of row.slots.entries()) {
					const room = side ? row.slack - row.x : row.x;
					slot.photo = room - gap > row.height / 2 ? deal(side) : -1;
					slot.from = i * 0.16 + side * 0.08;
				}
			}
			// The middle row moves first, then the ones around it.
			order = rows
				.filter((row) => row.stops.length > 1)
				.sort((a, b) => b.slack - a.slack);
		}
		function measure() {
			left = title.offsetLeft;
			width = title.offsetWidth;
			height = page.offsetHeight;
			gap = Number.parseFloat(getComputedStyle(title).rowGap);
			for (const row of rows) {
				const share = row.slack ? row.x / row.slack : 0;
				row.top = title.offsetTop + row.el.offsetTop;
				row.height = row.el.offsetHeight;
				row.wordWidth = row.word?.offsetWidth ?? -gap;
				row.rest = row.word?.offsetLeft ?? 0;
				row.slack = width - row.wordWidth;
				row.x = share * row.slack;
				row.speed = 0;
			}
			homes = images.map(({ parentElement: li }) => ({
				x: li?.offsetLeft ?? 0,
				y: li?.offsetTop ?? 0,
				w: li?.offsetWidth ?? 0,
				h: li?.offsetHeight ?? 0,
			}));
		}

		function step() {
			const row = order[beat % order.length];
			const before = row.stops[row.stop];
			row.stop = (row.stop + 1) % row.stops.length;
			// The side that gains room gets the next photo.
			const side = row.stops[row.stop] > before ? 0 : 1;
			row.slots[side].photo = deal(side);
			beat++;
			draw();
		}
		function plan(delay: number) {
			clearTimeout(timer);
			if (!started || pause.current || !visible || pour) return;
			timer = window.setTimeout(() => {
				if (!document.hidden) step();
				plan(beat % order.length ? CUT : HOLD);
			}, delay);
		}
		function release() {
			const open = rows.flatMap((row) =>
				row.slots
					.map((slot, side) => ({ row, slot, side }))
					.filter(({ row, slot, side }) => {
						const share = row.stops[row.stop];
						return slot.photo >= 0 && (side ? 1 - share : share) > 0;
					}),
			);
			if (!open.length) return;
			// What is showing leaves first, then the rest from the same gaps.
			const top = open.map(({ slot }) => slot.photo);
			const next = [0, 0];
			pour = photos.map((_, i) => {
				const own = top.indexOf(i);
				if (own >= 0) return { ...open[own], turn: own };
				const side = sideOf(i);
				const near = open.filter((gap) => gap.side === side);
				const from = near.length ? near : open;
				const n = next[side]++;
				return { ...from[n % from.length], turn: open.length + n * 2 + side };
			});
		}

		function draw() {
			if (!frame && visible) frame = requestAnimationFrame(render);
		}
		function render(now: number) {
			frame = 0;
			const dt = last ? Math.min((now - last) / 1000, 0.04) : 0.016;
			const goal = Math.max(0, -root.getBoundingClientRect().top);
			scroll += (goal - scroll) * (1 - Math.exp(-10 * dt));
			if (Math.abs(goal - scroll) < 0.3) scroll = goal;
			let moving = scroll !== goal;

			const age = started ? (now - started) / 1000 : 0;
			for (const row of rows) {
				const target = row.stops[row.stop] * row.slack;
				for (let i = 0; i < 4; i++) {
					row.speed +=
						((target - row.x) * STIFFNESS - row.speed * DAMPING) * (dt / 4);
					row.x += row.speed * (dt / 4);
				}
				if (Math.abs(row.speed) < 1 && Math.abs(target - row.x) < 0.1) {
					row.x = target;
					row.speed = 0;
				} else moving = true;
				if (row.word)
					row.word.style.transform = `translate3d(${row.x - row.rest}px,0,0)`;
				for (const [side, slot] of row.slots.entries()) {
					// Photos open outward from the word to the margin.
					const t = clamp((age - slot.from) / 0.9);
					const fill = 1 - (1 - t) ** 4;
					if (started && t < 1) moving = true;
					if (side) {
						slot.left = left + row.x + row.wordWidth + gap;
						slot.right = mix(slot.left, left + width, fill);
					} else {
						slot.right = left + row.x - gap;
						slot.left = mix(slot.right, left, fill);
					}
				}
			}

			if (started && scroll > 2 && !pour) release();
			else if (scroll <= 2 && pour) {
				pour = null;
				plan(HOLD / 2);
			}

			const shown = showing();
			for (const [i, img] of images.entries()) {
				const place = pour?.[i];
				const at = shown.indexOf(i);
				const row = place?.row ?? rows[at >> 1];
				const slot = place?.slot ?? row?.slots[at & 1];
				const start = 0.03 + (place?.turn ?? 0) * 0.021;
				const k = place ? smooth(clamp((scroll / height - start) / 0.42)) : 0;
				const home = homes[i];
				const gapWidth = slot ? slot.right - slot.left : 0;
				if (!slot || (k === 0 && (at < 0 ? !place : gapWidth < 1))) {
					img.style.visibility = "hidden";
					continue;
				}
				// The box travels from the gap to the photo's own place, uncropped.
				const w = mix(Math.max(1, gapWidth), home.w, k);
				const h = mix(row.height, home.h, k);
				const cx = mix((slot.left + slot.right) / 2, home.x + home.w / 2, k);
				const cy = mix(row.top + row.height / 2, home.y + home.h / 2, k);
				const scale = Math.max(w / home.w, h / home.h);
				const spareX = home.w - w / scale;
				const spareY = home.h - h / scale;
				const cropX =
					clamp((photos[i][3] * home.w - w / scale / 2) / (spareX || 1)) *
					spareX;
				const cropY =
					clamp((photos[i][4] * home.h - h / scale / 2) / (spareY || 1)) *
					spareY;
				img.style.visibility = "visible";
				img.style.zIndex = String(photos.length - (place?.turn ?? 0));
				img.style.clipPath = `inset(${cropY}px ${spareX - cropX}px ${spareY - cropY}px ${cropX}px)`;
				img.style.transform = `translate3d(${cx - w / 2 - cropX * scale - home.x}px,${cy - h / 2 - cropY * scale - home.y}px,0) scale(${scale})`;
			}
			last = moving ? now : 0;
			if (moving) draw();
		}

		let gone = false;
		build();
		Promise.allSettled(
			showing()
				.filter((i) => i >= 0)
				.map((i) => (images[i] as HTMLImageElement).decode()),
		)
			.then(() => document.fonts.ready)
			.then(() => {
				if (gone) return;
				measure();
				started = performance.now();
				draw();
				plan(HOLD / 1.6);
			});

		resume.current = () => plan(CUT);
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			if (visible) {
				draw();
				plan(HOLD / 2);
			} else {
				cancelAnimationFrame(frame);
				frame = 0;
				last = 0;
				clearTimeout(timer);
			}
		});
		observer.observe(root);
		const sizing = new ResizeObserver(() => {
			measure();
			draw();
		});
		sizing.observe(root);
		sizing.observe(title);
		const turn = () => {
			for (const row of rows) if (row.word) row.word.style.transform = "";
			build();
			draw();
		};
		portrait.addEventListener("change", turn);
		window.addEventListener("scroll", draw, { passive: true });
		return () => {
			gone = true;
			resume.current = null;
			observer.disconnect();
			sizing.disconnect();
			cancelAnimationFrame(frame);
			clearTimeout(timer);
			portrait.removeEventListener("change", turn);
			window.removeEventListener("scroll", draw);
			for (const row of rows) if (row.word) row.word.style.transform = "";
			for (const img of images) img.removeAttribute("style");
		};
	}, [live]);

	const still = (file: number) => (
		<img loading="lazy" src={`/orbit/${file}.webp`} alt="" />
	);
	return (
		<section ref={section} className="line">
			<div className="line-page">
				<h1 className="line-title">
					<span data-row="ambition" className="line-row">
						<span>Ambition</span>
						{still(28)}
					</span>{" "}
					<span data-row="loves" className="line-row">
						{still(15)}
						<span>loves</span>
						{still(14)}
					</span>{" "}
					<span data-row="upper" className="line-row">
						{still(10)}
						{still(26)}
					</span>
					<span data-row="lower" className="line-row">
						{still(5)}
						{still(33)}
					</span>
					<span data-row="company" className="line-row">
						{still(33)}
						<span>company</span>
					</span>
				</h1>
				<p className="absolute bottom-4 left-4 md:bottom-8 md:left-10 text-[13px] md:text-sm leading-snug">
					New York, NY
					<br />
					San Francisco, CA
				</p>
				<button
					type="button"
					className="absolute z-20 right-5 bottom-5 bg-white p-3 rounded-full motion-reduce:hidden opacity-0 pointer-events-none focus-visible:opacity-100 focus-visible:pointer-events-auto"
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
			<ul className="line-photos">
				{photos.map(([file, label, aspect]) => (
					<li key={file} style={{ "--aspect": aspect } as CSSProperties}>
						<img
							src={`/orbit/${file}.webp`}
							alt={label}
							decoding="sync"
							draggable={false}
						/>
					</li>
				))}
			</ul>
		</section>
	);
}
