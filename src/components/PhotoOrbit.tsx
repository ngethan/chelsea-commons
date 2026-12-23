import {
	ArrowLeft,
	ArrowRight,
	MoveHorizontal,
	Pause,
	Play,
	X,
} from "lucide-react";
import { Dialog } from "radix-ui";
import { type RefObject, useEffect, useRef, useState } from "react";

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

export function PhotoOrbit({
	mark,
}: { mark: RefObject<SVGSVGElement | null> }) {
	const scene = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const [current, select] = useState<number | null>(null);
	const stopped = paused || current !== null;
	const freeze = useRef(false);
	const redraw = useRef<() => void>(null);
	useEffect(() => {
		freeze.current = stopped;
		redraw.current?.();
	}, [stopped]);

	useEffect(() => {
		if (!scene.current) return;
		const root = scene.current;
		redraw.current = requestDraw;
		const cards = Array.from(root.querySelectorAll("button"));
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let width = 0;
		let height = 0;
		let phone = false;
		let originX = 0;
		let originY = 0;
		let hovering = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let elapsed = 0;
		let phase = 0;
		let velocity = 0;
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
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			const still = reduced.matches;
			if (still || freeze.current || press) elapsed = Math.max(2, elapsed);
			if (!freeze.current && !press && !still) {
				elapsed += dt;
				phase += dt * ((hovering ? 0.012 : 0.087) + velocity);
				velocity *= Math.exp(-4 * dt);
				x += (targetX - x) * (1 - Math.exp(-5 * dt));
				y += (targetY - y) * (1 - Math.exp(-5 * dt));
				requestDraw();
			}
			const scroll = still
				? 0
				: Math.max(0, Math.min(1, -root.getBoundingClientRect().top / height));
			// Straighten the front arc into a contact strip as the headline leaves.
			const t = Math.min(1, scroll / 0.52);
			const flat = t * t * (3 - 2 * t);
			root.parentElement?.style.setProperty(
				"--cue",
				String(Math.max(0, 1 - scroll * 6)),
			);
			root.parentElement?.style.setProperty(
				"--cue-visibility",
				scroll >= 1 / 6 ? "hidden" : "visible",
			);
			if (mark.current)
				mark.current.style.transform = `rotate(${-phase - flat * 0.64 - Math.max(0, 1 - elapsed / 1.5) ** 2 * 2}rad)`;
			const radius = width * (phone ? 1.02 : 0.44);
			const rise = height * (phone ? 0.289 : 0.276);
			for (const [i, card] of cards.entries()) {
				// Split the deck at the mark and deal around the type in both directions.
				const target = i * step + phase + flat * 0.64;
				const start = i < count / 8 ? -Math.PI * 0.75 : Math.PI * 1.25;
				const delay = (Math.PI - Math.abs(start - i * step)) * 0.14;
				const intro =
					Math.max(0, 1 - Math.max(0, elapsed - delay) / 1.25) ** 2.5;
				const angle = target + (start - target) * intro;
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				const far = Math.max(0, -depth);
				const jitter = Math.sin(i * 8.2 + elapsed * 0.52);
				const z = (depth * 0.245 + Math.sin(i * 4) * 0.04) * (1 - flat);
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = 1 - z;
				const dx = side * radius + width * (0.012 * jitter + x * 0.032 * depth);
				const dy =
					depth * rise +
					height * (0.022 * jitter - 0.025 * side + y * 0.03 * depth);
				const stripX =
					(Math.atan2(side, depth) / step) * width * (phone ? 0.44 : 0.178);
				const px =
					(dx * (1 - flat) + stripX * flat) * (1 - intro) -
					side * originX * Math.SQRT2 * intro;
				const py =
					dy * (1 - flat) +
					height * 0.31 * flat +
					(originY + rise * Math.SQRT1_2) * intro ** 4;
				const hidden = Math.abs(px) > width * 0.72 || flat * far >= 1 / 6;
				if (card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const tabIndex = Math.abs(px) < width * 0.49 ? 0 : -1;
				if (card.tabIndex !== tabIndex) card.tabIndex = tabIndex;
				const scale =
					(1 - intro) * ((1 - flat) * (1 - 0.16 * side ** 2) + flat * 1.35);
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 27 + x * 12) * (1 - flat)}deg) rotateX(${(y * -10 - depth * 8) * (1 - flat)}deg) rotateZ(${(jitter * 5 + side * 3 - intro * 35) * (1 - flat)}deg) scale(${scale})`;
				card.style.opacity = String(
					(1 - far * 0.53) * (1 - intro) * Math.max(0, 1 - flat * far * 6),
				);

				card.style.zIndex = String(Math.round(100 + z * 100));
				card.style.filter =
					far > 0.25 ? `blur(${Math.round(far * 4) * 0.5}px)` : "none";
			}
		}
		function requestDraw() {
			if (visible && !frame) frame = requestAnimationFrame(draw);
		}
		function resize() {
			width = root.clientWidth;
			height = root.clientHeight;
			if (mark.current) {
				const box = mark.current.getBoundingClientRect();
				originX = box.left + box.width / 2 - width / 2;
				originY =
					box.top +
					box.height / 2 -
					root.getBoundingClientRect().top -
					height / 2;
			}
			phone = width < 700 || height > width * 1.1;
			for (const [i, card] of cards.entries()) {
				const size = phone
					? Math.min(width * 0.32, height * 0.17)
					: Math.min(width * 0.118, height * 0.195);
				card.style.width = `${size * (photos[i][2] ? 1 : 0.64)}px`;
			}
			requestDraw();
		}
		function leave() {
			hovering = false;
			targetX = 0;
			targetY = 0;
		}
		function down(e: PointerEvent) {
			if (!e.isPrimary || e.button !== 0) return;
			press = e;
			previous = e.clientX;
			stamp = e.timeStamp;
			dragged = false;
			velocity = 0;
		}
		function move(e: PointerEvent) {
			if (!e.isPrimary) return;
			if (!press) {
				hovering =
					e.pointerType === "mouse" && e.target instanceof HTMLImageElement;
				targetX = e.clientX / width - 0.5;
				targetY = e.clientY / height - 0.5;
				return;
			}
			if (!dragged && Math.abs(e.clientX - press.clientX) < 5) return;
			dragged = true;
			root.setPointerCapture(e.pointerId);
			const delta =
				((e.clientX - previous) / (width * (phone ? 1.02 : 0.44))) *
				(press.clientY < root.getBoundingClientRect().top + height / 2
					? -1
					: 1);
			phase += delta;
			velocity = Math.max(
				-4,
				Math.min(4, (delta * 1000) / Math.max(8, e.timeStamp - stamp)),
			);
			previous = e.clientX;
			stamp = e.timeStamp;
			requestDraw();
		}
		function up(e: PointerEvent) {
			if (e.pointerId !== press?.pointerId) return;
			press = null;
			if (e.timeStamp - stamp > 80 || freeze.current || reduced.matches)
				velocity = 0;
			requestDraw();
		}
		function click(e: MouseEvent) {
			if (dragged && e.detail) e.stopPropagation();
		}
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
		root.addEventListener("pointerleave", leave);
		root.addEventListener("pointerdown", down);
		root.addEventListener("pointermove", move);
		window.addEventListener("pointerup", up);
		window.addEventListener("pointercancel", up);
		root.addEventListener("click", click, true);
		window.addEventListener("scroll", requestDraw);
		reduced.addEventListener("change", requestDraw);
		return () => {
			redraw.current = null;
			observer.disconnect();
			sizing.disconnect();
			cancelAnimationFrame(frame);
			root.removeEventListener("pointerleave", leave);
			root.removeEventListener("pointerdown", down);
			root.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
			root.removeEventListener("click", click, true);
			window.removeEventListener("scroll", requestDraw);
			reduced.removeEventListener("change", requestDraw);
		};
	}, [mark]);
	function stepBy(direction: number) {
		select((index) => ((index ?? 0) + direction + count) % count);
	}
	return (
		<>
			<div
				ref={scene}
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none perspective-[1000px] isolate"
			>
				{photos.map(([id, label], i) => (
					<button
						key={id}
						type="button"
						onClick={() => select(i)}
						className="absolute top-1/2 left-1/2 opacity-0 cursor-zoom-in active:cursor-grabbing"
					>
						<img
							draggable={false}
							className="w-full rounded-[3px] grayscale hover:grayscale-0 hover:scale-110 motion-safe:transition duration-300"
							src={`/orbit/${id}.webp`}
							alt={label}
							onError={(e) => {
								e.currentTarget
									.closest("button")
									?.style.setProperty("display", "none");
							}}
						/>
					</button>
				))}
			</div>
			<div className="orbit-cue absolute left-1/2 -translate-x-1/2 bottom-5 md:bottom-8 flex items-center gap-2 text-sm whitespace-nowrap">
				<MoveHorizontal size={18} strokeWidth={1.5} /> Drag to spin
				<button
					className="motion-reduce:hidden cursor-pointer p-3 rounded-full hover:bg-black/5"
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
			</div>
			<Dialog.Root open={current !== null} onOpenChange={() => select(null)}>
				<Dialog.Portal>
					<Dialog.Overlay className="fixed inset-0 bg-black/95 z-(--z-modal-backdrop)" />
					{current !== null && (
						<Dialog.Content
							aria-describedby={undefined}
							className="fixed inset-0 m-auto w-fit h-fit max-w-[92vw] text-white z-(--z-modal) outline-none"
							onKeyDown={(e) => {
								if (e.key === "ArrowLeft") stepBy(-1);
								if (e.key === "ArrowRight") stepBy(1);
							}}
						>
							<Dialog.Close
								className="absolute -top-12 right-0 py-2 cursor-pointer"
								aria-label="Close"
							>
								<X />
							</Dialog.Close>
							<img
								className="max-h-[68svh] mx-auto"
								src={`/orbit/${photos[current][0]}.webp`}
								alt=""
							/>
							<div className="flex items-center mt-2 gap-2">
								<Dialog.Title className="mr-auto">
									{photos[current][1]}
								</Dialog.Title>
								<button
									type="button"
									className="p-2 cursor-pointer"
									aria-label="Previous photo"
									onClick={() => stepBy(-1)}
								>
									<ArrowLeft />
								</button>
								<button
									type="button"
									className="p-2 cursor-pointer"
									aria-label="Next photo"
									onClick={() => stepBy(1)}
								>
									<ArrowRight />
								</button>
							</div>
						</Dialog.Content>
					)}
				</Dialog.Portal>
			</Dialog.Root>
		</>
	);
}
