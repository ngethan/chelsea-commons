import { ArrowLeft, ArrowRight, Pause, Play, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { useEffect, useRef, useState } from "react";

// WebP id, description, can lead the foreground, accent drawn from the print
const photos = [
	[10, "Boat party", true, "#2a95c0"],
	[15, "Friends on the rooftop", false, "#b68685"],
	[14, "Making pasta", true, "#c0732a"],
	[1, "Poker night", false, "#467360"],
	[34, "By the Statue of Liberty", true, "#437783"],
	[5, "Friends at dinner", false, "#c0702a"],
	[11, "Dinner by the wine shelves", true, "#c0652a"],
	[16, "Rooftop mixer", false, "#90718c"],
	[7, "Talking across the table", false, "#c08d2a"],
	[27, "Pizza and board games at Harvey", true, "#965550"],
	[26, "Dinner with M13", false, "#507e92"],
	[32, "Builders Cup", true, "#c0a02a"],
	[2, "Dinner by candlelight", false, "#c0682a"],
	[9, "Dinner with Cory Levy", false, "#c0882a"],
	[13, "Sidewalk dinner", true, "#2a80c0"],
	[19, "Builders Cup team", false, "#92703c"],
	[33, "Rooftop social", false, "#bb7877"],
	[28, "Stripe dinner", true, "#c0682a"],
	[29, "Dinner with Lerer Hippeau", false, "#995d72"],
] as const;
const count = photos.length;
const step = (2 * Math.PI) / count;

export function PhotoOrbit() {
	const scene = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const [current, select] = useState(0);
	const [open, setOpen] = useState(false);
	const origin = useRef("center");
	const wash = useRef<HTMLDivElement>(null);
	const stopped = paused || open;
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
		const images = root.querySelectorAll("img");
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let width = 0;
		let height = 0;
		let phone = false;
		let hovering = false;
		let visible = false;
		let frame = 0;
		let last = 0;
		let elapsed = 0;
		let phase = 0;
		let velocity = 0;
		let releaseSpeed = 0;
		let drift = 0;
		let drag = 0;
		let scroll = 0;
		let front = -1;
		let radius = 0;
		let stripStep = 0;
		let flat = 0;
		const prints: { center: number; width: number; ringScale: number }[] = [];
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
			if (still) elapsed = Math.max(elapsed, 2);
			if (!frozen) {
				elapsed += dt;
				// Let the idle motor slow down independently of a throw.
				drift +=
					((press ? 0 : hovering ? 0.009 : 0.082) - drift) *
					ease(press ? 22 : 4);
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
			const t = Math.min(1, scroll / 0.56);
			flat = t * t * (3 - 2 * t);
			root.parentElement?.style.setProperty(
				"--cue",
				String(Math.max(0, 1 - scroll * 6)),
			);
			root.parentElement?.style.setProperty(
				"--cue-visibility",
				scroll >= 1 / 6 ? "hidden" : "visible",
			);
			const rotation = phase + flat * 0.28;
			const nearest = ((Math.round(-rotation / step) % count) + count) % count;
			if (nearest !== front) {
				front = nearest;
				if (wash.current) wash.current.style.backgroundColor = photos[front][3];
			}
			const rise = height * 0.28;
			for (const [i, card] of cards.entries()) {
				// Fan out from a stack below the headline, farthest prints first.
				const offset = (i > count / 2 ? i - count : i) * step;
				const target = offset + rotation;
				const delay = 0.12 + (Math.PI - Math.abs(offset)) * 0.1;
				const deal = Math.min(1, Math.max(0, (elapsed - delay) / 1.25));
				const intro = (1 - deal) ** 3 * (1 + 3 * deal);
				// Increase spacing on the tight turns without disturbing the strip.
				const orbit = phone
					? target
					: target - 0.055 * Math.sin(2 * target) * (1 - flat);
				const angle = orbit * (1 - intro);
				const side = Math.sin(angle);
				const depth = Math.cos(angle);
				const far = Math.max(0, -depth);
				const jitter = Math.sin(i * 8.2 + elapsed * 0.52);
				const z = depth * 0.22 * (1 - flat);
				// Keep the projected ellipse centered while perspective sizes each print.
				const distance = 1 - z;
				const dx = side * radius + width * (0.003 * jitter + x * 0.032 * depth);
				const dy =
					depth * rise +
					height * (0.008 * jitter - 0.017 * side + y * 0.03 * depth);
				// Keep each print's offset in the strip and wrap behind the ring.
				const print = prints[i];
				const stripX =
					print.center -
					prints[0].center +
					(Math.atan2(side, depth) / step - i) * stripStep;
				const mix = flat * Math.max(0, 1 - 2 * far);
				const px = dx * (1 - mix) + stripX * mix;
				const py = dy * (1 - mix) + height * 0.31 * mix;
				const hidden =
					Math.abs(px) > width / 2 + print.width || flat * far >= 1 / 6;
				if (card.hidden !== hidden) card.hidden = hidden;
				if (hidden) continue;
				const tabIndex = Math.abs(px) < width * 0.49 ? 0 : -1;
				if (card.tabIndex !== tabIndex) card.tabIndex = tabIndex;
				const scale =
					(1 - 0.18 * intro) *
					((1 - flat) * (1 - 0.39 * side ** 2) * print.ringScale + flat);
				card.style.transform = `translate(-50%,-50%) translate3d(${px * distance}px,${py * distance}px,${z * 1000}px) rotateY(${(side * 16 + x * 12) * (1 - flat)}deg) rotateX(${(y * -10 - depth * 8) * (1 - flat)}deg) rotateZ(${(jitter * 3.5 + side * 2 + intro * jitter * 7) * (1 - flat)}deg) scale(${scale})`;
				card.style.opacity = String(
					(1 - far * 0.4) *
						Math.min(1, elapsed * 6) *
						Math.max(0, 1 - flat * far * 6),
				);

				card.style.filter =
					far > 0
						? `blur(${((far ** 2 * 1.6) / print.ringScale).toFixed(2)}px) saturate(${(1 - far * 0.25).toFixed(2)})`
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
			// Lay out at full strip resolution, then scale down into the ring.
			const stripHeight = Math.min(
				width * (phone ? 0.55 : 0.19),
				height * 0.3,
				320,
			);
			let left = 0;
			for (const [i, card] of cards.entries()) {
				const img = images[i];
				const w = stripHeight * (img.naturalWidth / img.naturalHeight || 1);
				card.style.width = `${w}px`;
				prints[i] = {
					center: left + w / 2,
					width: w,
					ringScale: (size * (photos[i][2] ? 1 : 0.64)) / w,
				};
				left += w + (phone ? 12 : 18);
			}
			stripStep = left / count;
			requestDraw();
		}
		function over(e: PointerEvent) {
			hovering =
				e.pointerType === "mouse" && e.target instanceof HTMLImageElement;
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
		root.addEventListener("load", resize, true);
		root.addEventListener("pointerover", over);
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
			root.removeEventListener("load", resize, true);
			cancelAnimationFrame(frame);
			root.removeEventListener("pointerover", over);
			root.removeEventListener("pointerleave", leave);
			root.removeEventListener("pointerdown", down);
			root.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
			root.removeEventListener("click", click, true);
			window.removeEventListener("scroll", requestDraw);
			reduced.removeEventListener("change", requestDraw);
		};
	}, []);
	function stepBy(direction: number) {
		select((index) => (index + direction + count) % count);
	}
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
				ref={wash}
				className="pointer-events-none absolute inset-0 opacity-[0.07] [mask-image:radial-gradient(ellipse_50%_30%_at_50%_82%,black,transparent)] motion-safe:transition-colors duration-[1600ms]"
			/>
			<div
				ref={scene}
				className="absolute inset-0 cursor-grab active:cursor-grabbing touch-pan-y touch-pinch-zoom select-none perspective-[1000px] isolate"
			>
				{photos.map(([id, label], i) => (
					<button
						key={id}
						type="button"
						onClick={(e) => {
							const rect = e.currentTarget.getBoundingClientRect();
							origin.current = `calc(50% + ${rect.x + rect.width / 2 - innerWidth / 2}px) calc(50% + ${rect.y + rect.height / 2 - innerHeight / 2}px)`;
							select(i);
							setOpen(true);
						}}
						className="absolute top-1/2 left-1/2 opacity-0 cursor-zoom-in active:cursor-grabbing"
					>
						<img
							draggable={false}
							className="w-full rounded-[5px] motion-safe:hover:scale-105 motion-safe:transition-transform duration-500 ease-out"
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
			<Dialog.Root open={open} onOpenChange={setOpen}>
				<Dialog.Portal>
					<Dialog.Overlay className="orbit-shade fixed inset-0 bg-black/95 z-(--z-modal-backdrop)" />

					<Dialog.Content
						aria-describedby={undefined}
						style={{ transformOrigin: origin.current }}
						className="orbit-view fixed inset-0 m-auto w-[min(900px,92vw)] h-fit text-white z-(--z-modal) outline-none"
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
							key={current}
							className="h-[min(65svh,92vw)] w-full object-contain"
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
				</Dialog.Portal>
			</Dialog.Root>
		</>
	);
}
