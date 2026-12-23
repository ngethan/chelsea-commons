import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
	CROWD,
	type CrowdPhoto,
	FINALE,
	FINALE_WIDTH,
	WIDTHS,
	crowdSrc,
} from "../data/crowd";
import {
	type Field,
	type Point,
	approach,
	makeRoom,
	pushIn,
	scatter,
	strongestColor,
	wrap,
} from "../lib/scatter";

/** The empty frame waiting for the visitor. */
const YOU = "you";
const YOU_ASPECT = 4 / 5;

/**
 * Seats are handed out from the middle of the field, so the boat and the empty
 * frame sit early in the list to be on screen from the start.
 */
const SEATS: (CrowdPhoto | typeof YOU)[] = [
	...CROWD.slice(0, 4),
	FINALE,
	...CROWD.slice(4, 6),
	YOU,
	...CROWD.slice(6),
];
const ASPECTS = SEATS.map((seat) => (seat === YOU ? YOU_ASPECT : seat.aspect));
const LARGE = SEATS.map((seat) => seat !== YOU && seat.large === true);
const FINALE_INDEX = SEATS.indexOf(FINALE);
const NAV_HEIGHT = 64;

/** Pixels a second the field drifts when nobody touches it. */
const DRIFT = 16;
/** Seconds each photo takes to glide in. */
const GLIDE = 2.1;
/** When each photo sets off: one alone, then one, then a few, then everyone. */
const setsOff = (order: number) =>
	[0, 0.7, 1.15, 1.45][order] ?? 1.45 + (order - 3) * 0.1;

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const easeOut = (t: number) => 1 - (1 - t) ** 4;
const easeInOut = (t: number) =>
	t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

type Item = {
	element: HTMLElement;
	/** Laid-out size, before any transform. */
	w: number;
	h: number;
	/** Its own copy of the camera, a little behind the real one. */
	camera: Point;
	/** The room it is making for the words and the others, eased. */
	aside: Point;
	/** When it arrived in the hero's clock, or null while it is loading. */
	from: number | null;
	at: Point;
	lift: number;
	color?: string;
};

type Controls = { setPaused: (paused: boolean) => void; stop: () => void };

function runScatter(
	stage: HTMLElement,
	still: boolean,
	onOpen: (open: boolean) => void,
): Controls {
	const section = stage.parentElement as HTMLElement;
	const words = stage.querySelector("[data-words]") as HTMLElement;
	const area = stage.querySelector("[data-area]") as HTMLElement;
	const items: Item[] = [
		...stage.querySelectorAll<HTMLElement>("[data-photo]"),
	].map((element) => ({
		element,
		w: 0,
		h: 0,
		camera: { x: 0, y: 0 },
		aside: { x: 0, y: 0 },
		from: null,
		at: { x: 0, y: 0 },
		lift: 0,
	}));
	const listeners = new AbortController();
	const { signal } = listeners;

	let screen = { w: 0, h: 0 };
	/** How far the middle of the visible area is from the middle of the stage. */
	let middle = 0;
	let field: Field = { width: 1, height: 1, spots: [] };
	let clear = { w: 0, h: 0 };

	const camera = { x: 0, y: 0 };
	const speed = { x: 0, y: 0 };
	const heading = { x: -1, y: 0 };
	const mouse = { x: 0, y: 0 };
	const look = { x: 0, y: 0 };
	let held: { id: number; x: number; y: number; at: number } | null = null;
	let dragging = false;
	let hovered = -1;
	let leading = -1;

	let clock = 0;
	let started = false;
	let progress = 0;
	let opened = false;
	let paused = false;
	let visible = true;
	let stopped = false;
	let raf = 0;
	let previous = 0;

	function measure() {
		screen = { w: stage.clientWidth, h: area.offsetHeight };
		middle = (NAV_HEIGHT + screen.h - stage.clientHeight) / 2;
		const portrait = screen.h > screen.w;
		field = scatter(ASPECTS, LARGE, {
			w: screen.w,
			h: screen.h - NAV_HEIGHT,
		});
		clear = {
			w: words.offsetWidth + (portrait ? 28 : 96),
			h: words.offsetHeight + (portrait ? 44 : 80),
		};
		items.forEach((item, i) => {
			const spot = field.spots[i];
			item.w = spot.w;
			item.h = spot.w / ASPECTS[i];
			// The finale is laid out at full screen size and scaled down, so it is
			// sharp when the camera reaches it.
			const width = i === FINALE_INDEX && !still ? coverWidth() : spot.w;
			item.element.style.width = `${width}px`;
			item.element.style.height = `${width / ASPECTS[i]}px`;
		});
	}

	/** The width at which the finale covers the whole stage. */
	const coverWidth = () =>
		Math.max(stage.clientWidth, stage.clientHeight * ASPECTS[FINALE_INDEX]) *
		1.01;

	function place(dt: number) {
		const push = easeInOut(clamp(progress / 0.72));
		const pan = clamp((progress - 0.45) / 0.55);
		const cover = coverWidth();

		const base = items.map(({ camera }, i): Point => {
			const { depth, x, y } = field.spots[i];
			return {
				x: (wrap(x + camera.x, field.width) + look.x) * depth,
				y: (wrap(y + camera.y, field.height) + look.y) * depth,
			};
		});
		const roomy = makeRoom(base, items, clear, screen.w < screen.h ? 12 : 24);
		// Wrapping happens off screen, so nobody sees this one catch up.
		const settle = dt === 0 ? 1 : 1 - Math.exp(-7 * dt);
		items.forEach((item, i) => {
			const { x, y } = base[i];
			item.aside.x += (roomy[i].x - x - item.aside.x) * settle;
			item.aside.y += (roomy[i].y - y - item.aside.y) * settle;
			item.at = { x: x + item.aside.x, y: y + item.aside.y };
		});

		let covered = false;
		const subject = items[FINALE_INDEX];
		const lens = { from: subject.w, to: cover, amount: push };
		items.forEach((item, i) => {
			const isFinale = i === FINALE_INDEX;
			const arrived =
				item.from === null
					? 0
					: Math.max(
							easeOut(clamp((clock - item.from) / GLIDE)),
							isFinale ? clamp(push * 5) : 0,
						);
			item.lift = approach(
				item.lift,
				i === hovered && !dragging ? 1 : 0,
				9,
				dt,
			);

			const { x, y, zoom } = pushIn(
				item.at,
				subject.at,
				lens,
				isFinale ? 1 : 0.7 * field.spots[i].depth,
			);
			// Everyone comes in from beyond the edge they are nearest.
			const away = Math.hypot(item.at.x, item.at.y) || 1;
			const reach = (1 - arrived) * Math.max(screen.w, screen.h) * 0.42;
			let left = x + (item.at.x / away) * reach;
			const top = y + (item.at.y / away) * reach;
			let scale = zoom * (1 + 0.035 * item.lift) * (0.82 + 0.18 * arrived);
			if (isFinale) {
				// On a phone the screen fits part of the boat, so scrolling pans it.
				const spare = Math.max(0, cover - stage.clientWidth) / 2;
				left += spare * (0.62 - 1.24 * easeInOut(pan)) * push ** 4;
				if (!still) scale *= item.w / cover;
			}
			const down = top + middle * (1 - push);
			if (isFinale)
				covered =
					item.from !== null &&
					push > 0.5 &&
					down - (item.h * zoom) / 2 <= 2 - stage.clientHeight / 2;
			const { element } = item;
			element.style.transform = `translate3d(${left.toFixed(2)}px,${down.toFixed(2)}px,0) translate(-50%,-50%) scale(${scale.toFixed(4)})`;
			element.style.opacity = `${clamp(arrived * 2.5)}`;
		});

		const fade = 1 - clamp(push * 3.2);
		words.style.opacity = `${fade}`;
		words.style.transform = `scale(${1 + push * 0.5})`;
		words.style.visibility = fade === 0 ? "hidden" : "";
		if (covered !== opened) {
			opened = covered;
			onOpen(opened);
		}
	}

	/** The interface borrows its one color from whichever photo is in play. */
	function lead() {
		let next = hovered;
		if (next < 0) {
			let nearest = Number.POSITIVE_INFINITY;
			items.forEach((item, i) => {
				if (!item.color || item.from === null) return;
				// Holding the lead takes a little less, so it doesn't flicker.
				const reach =
					Math.hypot(item.at.x, item.at.y) - (i === leading ? 60 : 0);
				if (reach < nearest) {
					nearest = reach;
					next = i;
				}
			});
		}
		if (next === leading || !items[next]?.color) return;
		leading = next;
		words.style.setProperty("--tint", items[next].color as string);
	}

	function tick(now: number) {
		raf = 0;
		if (stopped || !visible) return;
		const dt = Math.min((now - previous) / 1000 || 0, 0.05);
		previous = now;
		// Scrolling away early hurries the arrivals, so the push never opens on nothing.
		clock += dt * (1 + 20 * progress);

		const travel = section.offsetHeight - stage.offsetHeight;
		const scrolled = clamp(-section.getBoundingClientRect().top / travel);
		progress = approach(progress, scrolled, 9, dt);
		if (Math.abs(progress - scrolled) < 0.0002) progress = scrolled;

		if (!dragging) {
			// A throw decays into the drift instead of stopping, and the drift keeps
			// the direction of the last throw. Scrolling holds the field still.
			const rate = paused ? 0 : DRIFT * (1 - clamp(progress * 12));
			const portrait = screen.h > screen.w;
			speed.x = approach(speed.x, heading.x * rate, 1.7, dt);
			speed.y = approach(speed.y, portrait ? 0 : heading.y * rate, 1.7, dt);
			camera.x += speed.x * dt;
			camera.y += speed.y * dt;
		}
		look.x = approach(look.x, mouse.x * -14, 2.2, dt);
		look.y = approach(look.y, mouse.y * -10, 2.2, dt);
		items.forEach((item, i) => {
			// Bigger photos are heavier, so they follow the hand a moment later.
			const weight = 15 - 5 * clamp((field.spots[i].depth - 0.9) / 0.22);
			item.camera.x = approach(item.camera.x, camera.x, weight, dt);
			item.camera.y = approach(item.camera.y, camera.y, weight, dt);
		});
		place(dt);
		lead();
		raf = requestAnimationFrame(tick);
	}

	function wake() {
		if (raf || stopped || !started || still) return;
		previous = performance.now();
		raf = requestAnimationFrame(tick);
	}

	const photoUnder = (event: PointerEvent) =>
		items.findIndex((item) => item.element.contains(event.target as Node));

	stage.addEventListener(
		"pointerdown",
		(event) => {
			if (event.button !== 0 || still || progress > 0.05) return;
			held = {
				id: event.pointerId,
				x: event.clientX,
				y: event.clientY,
				at: event.timeStamp,
			};
			hovered = photoUnder(event);
		},
		{ signal },
	);
	stage.addEventListener(
		"pointermove",
		(event) => {
			if (event.pointerType === "mouse") {
				mouse.x = (event.clientX / screen.w) * 2 - 1;
				mouse.y = (event.clientY / screen.h) * 2 - 1;
				if (!held) hovered = photoUnder(event);
			}
			if (!held || held.id !== event.pointerId) return;
			const dx = event.clientX - held.x;
			const dy = event.pointerType === "mouse" ? event.clientY - held.y : 0;
			if (!dragging) {
				if (Math.hypot(dx, dy) < 5) return;
				dragging = true;
				stage.setPointerCapture(event.pointerId);
				stage.dataset.dragging = "";
			}
			const dt = Math.max(1, event.timeStamp - held.at) / 1000;
			camera.x += dx;
			camera.y += dy;
			speed.x = speed.x * 0.6 + (dx / dt) * 0.4;
			speed.y = speed.y * 0.6 + (dy / dt) * 0.4;
			held = {
				id: held.id,
				x: event.clientX,
				y: event.clientY,
				at: event.timeStamp,
			};
		},
		{ signal },
	);
	const release = (event: PointerEvent) => {
		if (!held || held.id !== event.pointerId) return;
		if (dragging) {
			// Held still before letting go means placed, not thrown.
			if (event.timeStamp - held.at > 80) speed.x = speed.y = 0;
			const fast = Math.hypot(speed.x, speed.y);
			const limit = Math.min(1, 2600 / (fast || 1));
			speed.x *= limit;
			speed.y *= limit;
			if (fast > 60) {
				heading.x = speed.x / fast;
				heading.y = speed.y / fast;
			}
		}
		held = null;
		dragging = false;
		delete stage.dataset.dragging;
		if (event.pointerType !== "mouse") hovered = -1;
	};
	stage.addEventListener("pointerup", release, { signal });
	stage.addEventListener("pointercancel", release, { signal });
	stage.addEventListener(
		"pointerleave",
		() => {
			mouse.x = mouse.y = 0;
			if (!held) hovered = -1;
		},
		{ signal },
	);
	// A drag that ends on the empty frame shouldn't open its link.
	stage.addEventListener(
		"click",
		(event) => {
			if (Math.hypot(speed.x, speed.y) > DRIFT * 3) event.preventDefault();
		},
		{ capture: true, signal },
	);

	const onScreen = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) wake();
	});
	onScreen.observe(stage);
	const resized = new ResizeObserver(() => {
		if (!started) return;
		measure();
		place(0);
	});
	resized.observe(stage);

	const sampler = document.createElement("canvas");
	sampler.width = sampler.height = 12;
	const sample = (image: HTMLImageElement) => {
		const ctx = sampler.getContext("2d", { willReadFrequently: true });
		if (!ctx) return undefined;
		ctx.drawImage(image, 0, 0, 12, 12);
		return strongestColor(ctx.getImageData(0, 0, 12, 12).data);
	};

	async function start() {
		measure();
		place(0);
		started = true;

		const onScreenFirst = (i: number) => {
			const { x, y } = items[i].at;
			const outside =
				Math.abs(x) - items[i].w / 2 > screen.w / 2 ||
				Math.abs(y) - items[i].h / 2 > screen.h / 2;
			return outside ? 1 : 0;
		};
		const order = items
			.map((_, i) => i)
			.sort((a, b) => onScreenFirst(a) - onScreenFirst(b) || a - b);

		let seat = 0;
		const arrive = async (i: number) => {
			const image = items[i].element.querySelector("img");
			await image?.decode().catch(() => {});
			if (stopped || (image && !image.naturalWidth)) return;
			if (image) items[i].color = sample(image);
			// A photo that loads late takes the next free moment, never an old one.
			items[i].from = still ? -9 : Math.max(clock, setsOff(seat++));
			if (still) place(0);
		};
		if (still) {
			clock = 1;
			await Promise.all(order.map(arrive));
			lead();
			return;
		}
		progress = clamp(
			-section.getBoundingClientRect().top /
				(section.offsetHeight - stage.offsetHeight),
		);
		wake();
		for (const i of order) {
			await arrive(i);
			if (stopped) return;
		}
	}
	start();

	return {
		setPaused(value) {
			paused = value;
		},
		stop() {
			stopped = true;
			cancelAnimationFrame(raf);
			listeners.abort();
			onScreen.disconnect();
			resized.disconnect();
			words.removeAttribute("style");
			for (const { element } of items) element.style.opacity = "0";
		},
	};
}

function Photo({ photo }: { photo: CrowdPhoto }) {
	const widths =
		photo === FINALE
			? [...WIDTHS, FINALE_WIDTH]
			: photo.large
				? WIDTHS
				: WIDTHS.slice(0, 1);
	return (
		<img
			src={crowdSrc(photo, WIDTHS[0])}
			srcSet={widths.map((w) => `${crowdSrc(photo, w)} ${w}w`).join(", ")}
			sizes={
				photo === FINALE
					? "max(100vw, 150vh)"
					: "(orientation: portrait) 50vw, 22vw"
			}
			alt=""
			draggable={false}
			decoding="async"
			className="size-full object-cover"
		/>
	);
}

export function ScatterHero({ onOpen }: { onOpen: (open: boolean) => void }) {
	const stageRef = useRef<HTMLDivElement>(null);
	const controls = useRef<Controls | null>(null);
	// The server sends the still version. Scripts and motion are both opt-in.
	const [live, setLive] = useState(false);
	const [paused, setPaused] = useState(false);

	useEffect(() => {
		const query = window.matchMedia("(prefers-reduced-motion: reduce)");
		const sync = () => setLive(!query.matches);
		sync();
		query.addEventListener("change", sync);
		return () => query.removeEventListener("change", sync);
	}, []);

	useEffect(() => {
		const stage = stageRef.current;
		if (!stage) return;
		const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		// Before the first effect settles, `live` is still the server's answer.
		if (live === still) return;
		const running = runScatter(stage, still, onOpen);
		controls.current = running;
		return () => running.stop();
	}, [live, onOpen]);

	useEffect(() => {
		controls.current?.setPaused(paused);
	}, [paused]);

	return (
		<section className={`relative -mt-16 ${live ? "h-[230lvh]" : ""}`}>
			<div
				ref={stageRef}
				className={`touch-pan-y select-none overflow-hidden ${
					live
						? "sticky top-0 h-lvh cursor-grab data-dragging:cursor-grabbing"
						: "relative h-(--stable-vh,100svh)"
				}`}
			>
				<div
					role="img"
					aria-label="Photos from Chelsea Commons dinners, mixers, and events"
				>
					{SEATS.map((seat) => (
						<div
							key={seat === YOU ? YOU : seat.name}
							data-photo
							className={`absolute top-1/2 left-1/2 overflow-hidden will-change-transform ${
								seat === FINALE
									? "z-2"
									: seat !== YOU && seat.large
										? "z-1"
										: ""
							}`}
							style={{ opacity: 0 }}
						>
							{seat === YOU ? (
								<Link
									to="/rsvp"
									target="_blank"
									rel="noopener noreferrer"
									tabIndex={-1}
									draggable={false}
									className="flex size-full items-end bg-neutral-100 p-3 text-neutral-500 text-sm leading-tight tracking-[-0.01em] no-underline transition-colors duration-500 hover:bg-neutral-200 hover:text-black"
								>
									You (hopefully)
								</Link>
							) : (
								<Photo photo={seat} />
							)}
						</div>
					))}
				</div>

				<div
					data-area
					className="pointer-events-none absolute inset-x-0 top-0 z-3 flex h-(--stable-vh,100svh) items-center justify-center pt-16"
				>
					<div data-words className="flex flex-col items-center text-center">
						<h1 className="font-medium text-[clamp(2.125rem,3.5vw,3.5rem)] leading-[1.02] tracking-[-0.045em]">
							Ambition loves <br className="landscape:hidden" />
							company
						</h1>
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="pointer-events-auto mt-5 flex h-11 items-center rounded-full bg-(--tint,#000) px-6 text-base text-white tracking-[-0.01em] no-underline outline-none transition-[background-color,scale] duration-700 ease-out hover:scale-105 focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 md:mt-6"
						>
							RSVP
						</Link>
					</div>
				</div>

				{live && (
					<button
						type="button"
						onClick={() => setPaused(!paused)}
						className="sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:bottom-6 focus-visible:left-6 focus-visible:z-3 focus-visible:rounded-full focus-visible:bg-black focus-visible:px-5 focus-visible:py-3 focus-visible:text-white"
					>
						{paused ? "Play the photos" : "Pause the photos"}
					</button>
				)}
			</div>
			{!live && (
				<img
					src={crowdSrc(FINALE, FINALE_WIDTH)}
					alt=""
					loading="lazy"
					className="block h-[85svh] w-full object-cover"
				/>
			)}
		</section>
	);
}
