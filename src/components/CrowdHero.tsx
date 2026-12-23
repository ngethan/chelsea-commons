import { Link } from "@tanstack/react-router";
import { Pause, Play } from "lucide-react";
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
	type Frame,
	type PhotoCell,
	type Placed,
	type Rect,
	type Word,
	arrivalTime,
	coverCrop,
	isPhoto,
	layoutCrowd,
	openRows,
	openUp,
	planFor,
	spring,
	stepSpring,
} from "../lib/crowd";

const WORDS: Word[] = ["Ambition", "loves", "company"];
const NAV_HEIGHT = 64;
const PHOTOS: CrowdPhoto[] = [...CROWD, FINALE];
const FINALE_INDEX = PHOTOS.length - 1;

/** The first photo starts cropped to one person and pulls back as others come. */
const CLOSE_UP = 1.8;
const CLOSE_UP_ORIGIN = "32% 46%";

/** Seconds between idle beats: a newcomer, then a longer hold. */
const BEATS = [1.5, 2.6];

/** Scroll progress through the pinned hero. */
const OPENED = 0.42;
const DIMMED = [0.4, 0.56] as const;
const SPOKEN = [0.46, 0.84] as const;

const STATEMENT =
	"A community of young, ambitious builders, operators, and founders in New York, born out of a house in Chelsea. We host dinners, mixers, and events across the city.";

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const between = (n: number, [from, to]: readonly [number, number]) =>
	clamp((n - from) / (to - from));
const easeInOut = (t: number) => t * t * (3 - 2 * t);

type Controls = { setPaused: (paused: boolean) => void; stop: () => void };

/**
 * Runs the crowd inside `stage`. Photos are painted on one canvas; the words
 * and the RSVP tile are real elements moved to match.
 */
function runCrowd(stage: HTMLElement, still: boolean): Controls {
	const section = stage.parentElement as HTMLElement;
	const canvas = stage.querySelector("canvas") as HTMLCanvasElement;
	const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
	const find = (name: string) =>
		stage.querySelector(`[data-crowd="${name}"]`) as HTMLElement;
	const words = Object.fromEntries(WORDS.map((w) => [w, find(w)])) as Record<
		Word,
		HTMLElement
	>;
	const you = find("you");
	const safeArea = find("area");
	const statement = [
		...stage.querySelectorAll<HTMLElement>("[data-crowd=statement] span"),
	];

	const images: (HTMLImageElement | undefined)[] = [];
	const lastShown: number[] = PHOTOS.map(() => -1);
	let turn = 0;

	let width = 0;
	let height = 0;
	let frame: Frame;
	let crowd: ReturnType<typeof openRows>;
	let waiting: { row: number; index: number; order: number; photo: number }[];
	const settled = spring(0);

	let clock = 0;
	let nextBeat = 0;
	let beat = 0;
	let alone: PhotoCell | undefined;
	const closeUp = spring(0);
	let leader: PhotoCell | null = null;
	let pointed: PhotoCell | null = null;
	let placed: Placed[] = [];
	let paused = false;
	let visible = true;
	let raf = 0;
	let previous = 0;
	let started = false;
	let stopped = false;

	const cells = () => crowd.rows.flatMap((row) => row.cells).filter(isPhoto);

	function load(photo: number, size: number) {
		const image = new Image();
		image.src = crowdSrc(PHOTOS[photo], size);
		return image.decode().then(
			() => {
				images[photo] = image;
				if (still) paint();
			},
			() => {},
		);
	}

	function seat(row: number, index: number, photo: number, weight: number) {
		const cell: PhotoCell = {
			photo,
			weight,
			open: spring(0, 1),
			lean: spring(1),
			age: 0,
		};
		crowd.rows[row].cells.splice(index, 0, cell);
		crowd.rows[row].open.to = 1;
		lastShown[photo] = turn++;
		return cell;
	}

	/** Seat whoever is due, keeping each at the place the plan gave them. */
	function admit(until: number) {
		for (const spot of [...waiting]) {
			if (arrivalTime(spot.order) > until || !images[spot.photo]) continue;
			waiting.splice(waiting.indexOf(spot), 1);
			const later = waiting.filter(
				(w) => w.row === spot.row && w.index < spot.index,
			).length;
			const { weight } = crowd.spots.find(
				(s) => s.row === spot.row && s.index === spot.index,
			)?.spot as { weight: number };
			seat(spot.row, spot.index - later, spot.photo, weight);
		}
	}

	function begin() {
		const plan = planFor(width, height);
		crowd = openRows(plan);
		const last = crowd.spots.length - 1;
		waiting = crowd.spots.map(({ row, index, spot }) =>
			spot.order === "finale"
				? { row, index, order: last, photo: FINALE_INDEX }
				: { row, index, order: spot.order, photo: spot.order },
		);
		waiting.sort((a, b) => a.order - b.order);
		leader = null;
		pointed = null;
	}

	/** Everyone who has loaded, in place, with no arrival. */
	function finish() {
		admit(Number.POSITIVE_INFINITY);
		for (const cell of cells()) {
			cell.open = spring(1);
			cell.age = 9;
		}
		for (const row of crowd.rows) row.open = spring(row.open.to);
		settled.x = settled.to = 1;
	}

	function measure() {
		const wasTall = height >= width;
		const first = width === 0;
		width = stage.clientWidth;
		height = safeArea.offsetHeight;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(stage.clientHeight * dpr);
		ctx.setTransform(canvas.width / width, 0, 0, canvas.width / width, 0, 0);
		const tall = height >= width;
		const gap = width < 640 ? 4 : 6;
		const typeHeight = words.Ambition.offsetHeight;
		frame = {
			area: { x: 0, y: NAV_HEIGHT, w: width, h: height - NAV_HEIGHT },
			gap,
			typeHeight,
			wordWidths: {
				Ambition: words.Ambition.offsetWidth,
				loves: words.loves.offsetWidth,
				company: words.company.offsetWidth,
			},
			you: {
				w: Math.round(tall ? width * 0.46 : Math.max(240, width * 0.2)),
				h: tall ? 112 : Math.min(120, (height - NAV_HEIGHT) * 0.24),
			},
		};
		if (first || tall !== wasTall) {
			begin();
			if (!first) finish();
		}
	}

	/** One beat: somebody new squeezes in, or somebody already here leans in. */
	function nextIdleBeat() {
		beat++;
		nextBeat = clock + BEATS[beat % BEATS.length];
		const candidates = cells().filter(
			(c) => c.open.to === 1 && c !== leader && c !== pointed,
		);
		if (candidates.length === 0) return;
		const pick = candidates[Math.floor(Math.random() * candidates.length)];
		const showing = new Set(cells().map((c) => c.photo));
		const next = images
			.map((image, photo) => ({ image, photo }))
			.filter(({ image, photo }) => image && !showing.has(photo))
			.sort((a, b) => lastShown[a.photo] - lastShown[b.photo])[0];
		if (beat % 2 === 1 && next && pick.photo !== FINALE_INDEX) {
			const row = crowd.rows.findIndex((r) => r.cells.includes(pick));
			const index = crowd.rows[row].cells.indexOf(pick);
			pick.open.to = 0;
			leader = seat(
				row,
				index + (Math.random() < 0.5 ? 0 : 1),
				next.photo,
				pick.weight,
			);
		} else {
			leader = pick;
		}
	}

	function scrollProgress() {
		const travel = section.offsetHeight - stage.offsetHeight;
		if (still || travel <= 0) return 0;
		return clamp(-section.getBoundingClientRect().top / travel);
	}

	function advance(dt: number, progress: number) {
		clock += dt;
		const last = arrivalTime(crowd.spots.length - 1);
		// Someone who scrolls has seen enough of the intro: let everyone in now.
		if (progress > 0.01) clock = Math.max(clock, last);
		admit(clock);
		if (alone && clock > arrivalTime(2)) alone.open.to = 1;
		if (clock > arrivalTime(3)) closeUp.to = 0;
		stepSpring(closeUp, dt, 3, 1);
		if (clock > last + 0.25) settled.to = 1;
		if (clock > last && nextBeat === 0) nextBeat = clock + 1.6;

		const calm = progress > 0.01;
		if (calm) leader = null;
		else if (!paused && !pointed && nextBeat > 0 && clock > nextBeat)
			nextIdleBeat();

		const front = calm ? null : (pointed ?? leader);
		for (const row of crowd.rows) {
			const leads = front !== null && row.cells.includes(front);
			row.lean.to = leads ? 1.5 : 1;
			stepSpring(row.lean, dt, 4.2, 0.9);
			stepSpring(row.open, dt, 7.5, 0.86);
			row.cells = row.cells.filter(
				(c) => !isPhoto(c) || c.open.to === 1 || c.open.x > 0.004,
			);
			for (const cell of row.cells) {
				if (!isPhoto(cell)) continue;
				cell.age += dt;
				cell.lean.to = cell === front ? 2.3 : 1;
				stepSpring(cell.lean, dt, 4.6, 0.86);
				stepSpring(cell.open, dt, cell.open.to === 1 ? 7.5 : 6, 0.84);
			}
		}
		stepSpring(settled, dt, 5, 1);
	}

	function drawPhoto(
		cell: PhotoCell,
		tile: Rect,
		zoom: number,
		focus: readonly [number, number],
	) {
		const image = images[cell.photo];
		if (!image || tile.w < 0.5 || tile.h < 0.5) return;
		if (tile.y > stage.clientHeight || tile.y + tile.h < 0) return;
		if (tile.x > width || tile.x + tile.w < 0) return;
		const crop = coverCrop(image, tile, focus, zoom);
		ctx.drawImage(
			image,
			crop.x,
			crop.y,
			crop.w,
			crop.h,
			tile.x,
			tile.y,
			tile.w,
			tile.h,
		);
		// Arrives overexposed, then settles, like a frame under a flash.
		const flash = 0.55 * Math.exp(-cell.age * 5);
		if (flash > 0.01) {
			ctx.fillStyle = `rgba(255,255,255,${flash})`;
			ctx.fillRect(tile.x, tile.y, tile.w, tile.h);
		}
	}

	function paint(progress = 0) {
		if (still) finish();
		const opening = easeInOut(clamp(progress / OPENED));
		placed = layoutCrowd(crowd.rows, frame, settled.x);
		const finale = placed.find(
			(p) => isPhoto(p.cell) && p.cell.photo === FINALE_INDEX,
		);
		const full = { x: 0, y: 0, w: width, h: stage.clientHeight };
		if (finale && opening > 0) placed = openUp(placed, finale, full, opening);

		ctx.fillStyle = "#000";
		ctx.fillRect(0, 0, full.w, full.h);
		for (const { cell, ...tile } of placed) {
			if (isPhoto(cell)) {
				const photo = PHOTOS[cell.photo];
				const sway = still ? 0 : clock * 0.22 + cell.photo * 1.7;
				let [x, y] = photo.focus;
				let zoom = 1.05 + (cell === alone ? closeUp.x : 0);
				if (cell.photo === FINALE_INDEX) {
					// On a phone the screen only fits part of the boat, so scrolling pans
					// across it.
					x += (0.2 - x + 0.6 * between(progress, [0.3, 1])) * opening;
					zoom -= 0.05 * opening;
				} else {
					x += Math.sin(sway) * 0.018;
					y += Math.cos(sway * 0.8) * 0.018;
				}
				drawPhoto(cell, tile, zoom, [x, y]);
				continue;
			}
			const element = cell === "you" ? you : words[cell];
			element.style.transform = `translate3d(${tile.x.toFixed(2)}px,${tile.y.toFixed(2)}px,0)`;
			if (cell === "you") {
				element.style.width = `${tile.w}px`;
				element.style.height = `${tile.h.toFixed(1)}px`;
			}
		}

		const dim = 0.68 * between(progress, DIMMED);
		if (dim > 0) {
			ctx.fillStyle = `rgba(0,0,0,${dim})`;
			ctx.fillRect(0, 0, full.w, full.h);
		}
		const spoken = between(progress, SPOKEN) * (statement.length + 3);
		statement.forEach((word, i) => {
			word.style.opacity = `${clamp((spoken - i) / 3)}`;
		});
	}

	function tick(now: number) {
		raf = 0;
		if (stopped || !visible) return;
		const dt = Math.min((now - previous) / 1000 || 0, 0.05);
		previous = now;
		const progress = scrollProgress();
		// Two half steps keep the springs steady when a phone drops frames.
		advance(dt / 2, progress);
		advance(dt / 2, progress);
		paint(progress);
		raf = requestAnimationFrame(tick);
	}

	function wake() {
		if (raf || stopped || !started || still) return;
		previous = performance.now();
		raf = requestAnimationFrame(tick);
	}

	const photoAt = (event: PointerEvent) => {
		const box = stage.getBoundingClientRect();
		const x = event.clientX - box.left;
		const y = event.clientY - box.top;
		const hit = placed.find(
			(p) =>
				isPhoto(p.cell) &&
				p.cell.open.to === 1 &&
				x >= p.x &&
				x <= p.x + p.w &&
				y >= p.y &&
				y <= p.y + p.h,
		);
		return hit && isPhoto(hit.cell) ? hit.cell : null;
	};
	const onPointer = (event: PointerEvent) => {
		if (event.pointerType === "mouse") {
			// Keep the current one while crossing a gap or a word.
			pointed = photoAt(event) ?? pointed;
			return;
		}
		if (event.type !== "pointerdown") return;
		const touched = photoAt(event);
		if (!touched) return;
		leader = touched;
		nextBeat = clock + 3;
	};
	const onLeave = () => {
		if (pointed) leader = pointed;
		pointed = null;
		nextBeat = Math.max(nextBeat, clock + 1.2);
	};
	stage.addEventListener("pointermove", onPointer, { passive: true });
	stage.addEventListener("pointerdown", onPointer, { passive: true });
	stage.addEventListener("pointerleave", onLeave);

	const onScreen = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) wake();
	});
	onScreen.observe(stage);

	const resized = new ResizeObserver(() => {
		if (!started) return;
		measure();
		if (still) paint();
	});
	resized.observe(stage);

	async function start() {
		const fontReady = document.fonts.load('500 100px "Neue Montreal"');
		await Promise.race([fontReady, new Promise((r) => setTimeout(r, 1500))]);
		if (stopped) return;
		measure();
		const size =
			width * Math.min(devicePixelRatio, 2) > 1000 ? WIDTHS[1] : WIDTHS[0];
		const everyone = PHOTOS.map((_, photo) => load(photo, size));
		// The page already shows the first photo, so this is usually instant.
		await Promise.race([everyone[0], new Promise((r) => setTimeout(r, 2500))]);
		if (stopped) return;
		started = true;
		if (still) {
			paint();
			stage.dataset.painted = "";
			return;
		}
		if (scrollProgress() > 0.01) {
			await Promise.all(everyone);
			if (stopped) return;
			clock = arrivalTime(crowd.spots.length);
			finish();
		} else {
			admit(0);
			alone = cells()[0];
			if (alone) {
				alone.age = 9;
				alone.open = spring(1);
				const [tile] = layoutCrowd(crowd.rows, frame, 0).filter((p) =>
					isPhoto(p.cell),
				);
				// Starts the size the page drew it, and takes its full place later.
				closeUp.x = closeUp.to = CLOSE_UP - 1.05;
				alone.open = spring((frame.typeHeight * 0.8) / 1.04 / tile.w);
			}
		}
		paint(scrollProgress());
		stage.dataset.painted = "";
		wake();
		Promise.all(everyone).then(() => {
			if (!stopped) load(FINALE_INDEX, FINALE_WIDTH);
		});
	}
	start();

	return {
		setPaused(value) {
			paused = value;
		},
		stop() {
			stopped = true;
			cancelAnimationFrame(raf);
			onScreen.disconnect();
			resized.disconnect();
			stage.removeEventListener("pointermove", onPointer);
			stage.removeEventListener("pointerdown", onPointer);
			stage.removeEventListener("pointerleave", onLeave);
			delete stage.dataset.painted;
			for (const element of [...Object.values(words), you])
				element.removeAttribute("style");
		},
	};
}

const line = "absolute inset-x-0 top-0 h-(--stable-vh,100svh)";
const word =
	"inline-block px-[0.07em] pb-[0.1em] leading-[0.94] group-data-painted/stage:absolute group-data-painted/stage:left-0 group-data-painted/stage:top-0 group-data-painted/stage:will-change-transform";

function Statement({ live }: { live: boolean }) {
	return (
		<p
			data-crowd="statement"
			className="max-w-[24ch] text-balance text-[clamp(1.9rem,4.3vw,4.25rem)] leading-[1.06] tracking-[-0.035em] portrait:text-[clamp(1.9rem,8vw,4.25rem)]"
		>
			{live
				? STATEMENT.split(" ").map((text, i) => (
						<span key={`${i}-${text}`} style={{ opacity: 0 }}>
							{text}{" "}
						</span>
					))
				: STATEMENT}
		</p>
	);
}

export function CrowdHero() {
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
		const running = runCrowd(stage, still);
		controls.current = running;
		return () => running.stop();
	}, [live]);

	useEffect(() => {
		controls.current?.setPaused(paused);
	}, [paused]);

	return (
		<section
			className={`relative -mt-16 bg-black text-white ${live ? "h-[340lvh]" : ""}`}
		>
			<div
				ref={stageRef}
				className={`group/stage overflow-hidden ${
					live ? "sticky top-0 h-lvh" : "relative h-(--stable-vh,100svh)"
				}`}
			>
				<div data-crowd="area" className={`${line} pointer-events-none`} />
				<canvas className="absolute inset-0 size-full opacity-0 group-data-painted/stage:opacity-100" />
				<div className={`${line} pointer-events-none pt-16`}>
					<h1 className="flex h-full flex-wrap content-center justify-center font-medium text-[min(11.4vw,20svh)] leading-none tracking-[-0.045em] portrait:text-[min(20.5vw,13svh)] group-data-painted/stage:static">
						<span data-crowd="Ambition" className={word}>
							Ambition
						</span>{" "}
						<span aria-hidden="true" className="hidden w-full portrait:block" />
						<span data-crowd="loves" className={word}>
							loves
						</span>{" "}
						<span
							aria-hidden="true"
							className="h-[1.04em] w-[0.8em] overflow-hidden group-data-painted/stage:hidden"
						>
							<img
								src={crowdSrc(CROWD[0], WIDTHS[0])}
								alt=""
								className="size-full object-cover"
								style={{
									objectPosition: CROWD[0].focus
										.map((f) => `${f * 100}%`)
										.join(" "),
									transform: `scale(${CLOSE_UP})`,
									transformOrigin: CLOSE_UP_ORIGIN,
								}}
							/>
						</span>
						<span aria-hidden="true" className="w-full" />
						<span data-crowd="company" className={word}>
							company
						</span>
					</h1>
				</div>
				<div className={`${line} pointer-events-none`}>
					<Link
						to="/rsvp"
						target="_blank"
						rel="noopener noreferrer"
						data-crowd="you"
						className="pointer-events-auto absolute right-0 bottom-0 flex h-28 w-[46%] flex-col justify-between bg-white p-3 text-black outline-none transition-colors duration-200 hover:bg-neutral-200 focus-visible:ring-4 focus-visible:ring-black focus-visible:ring-inset landscape:h-[min(7.5rem,(100svh-4rem)*0.24)] landscape:w-[max(20%,15rem)] md:p-4 group-data-painted/stage:top-0 group-data-painted/stage:right-auto group-data-painted/stage:bottom-auto group-data-painted/stage:left-0"
					>
						<span className="text-base leading-tight tracking-[-0.02em] md:text-lg">
							You (hopefully)
						</span>
						<span className="flex items-end justify-between font-medium text-[2rem] leading-none tracking-[-0.045em] md:text-[min(3.25rem,8svh)]">
							RSVP <span aria-hidden="true">→</span>
						</span>
					</Link>
					{live && (
						<button
							type="button"
							onClick={() => setPaused(!paused)}
							aria-label={paused ? "Play the photos" : "Pause the photos"}
							className="pointer-events-auto absolute bottom-0 left-0 flex size-11 items-center justify-center text-white"
						>
							<span className="flex size-7 items-center justify-center bg-black">
								{paused ? (
									<Play aria-hidden="true" className="size-3 fill-current" />
								) : (
									<Pause aria-hidden="true" className="size-3 fill-current" />
								)}
							</span>
						</button>
					)}
				</div>
				{live && (
					<div className="pointer-events-none absolute inset-0 flex items-end p-5 pb-[max(3rem,calc(100lvh-100svh+2rem))] md:p-12">
						<Statement live />
					</div>
				)}
			</div>
			{!live && (
				<div className="relative flex min-h-[80svh] items-end overflow-hidden p-5 py-12 md:p-12">
					<img
						src={crowdSrc(FINALE, FINALE_WIDTH)}
						alt=""
						loading="lazy"
						className="absolute inset-0 size-full object-cover opacity-35"
					/>
					<div className="relative">
						<Statement live={false} />
					</div>
				</div>
			)}
		</section>
	);
}
