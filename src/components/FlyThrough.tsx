import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FAR, fly, glide, hang, unit } from "../lib/flight";
import { photos } from "../lib/flight-photos";

const gap = FAR / photos.length;
// All in screens of scrolling: how far the flight lasts, then how long it takes
// to slow down and open out until every photo hangs around the words.
const flight = 1.9;
const opening = 1.15;
// Distance flown per screen scrolled, and per second at rest.
const pace = 2.6;
const drift = 0.07;

const smooth = (value: number) => {
	const t = Math.max(0, Math.min(1, value));
	return t * t * (3 - 2 * t);
};

export function FlyThrough() {
	const track = useRef<HTMLDivElement>(null);
	const stage = useRef<HTMLDivElement>(null);
	const words = useRef<HTMLDivElement>(null);
	const [paused, setPaused] = useState(false);
	const frozen = useRef(false);

	useEffect(() => {
		frozen.current = paused;
	}, [paused]);

	useEffect(() => {
		if (!track.current || !stage.current || !words.current) return;
		const [root, scene, text] = [track.current, stage.current, words.current];
		const cards = Array.from(scene.querySelectorAll("img"));
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		const view = { width: 0, height: 0, clearX: 0, clearY: 0 };
		const lean = { x: 0, y: 0 };
		const aim = { x: 0, y: 0 };
		let shape: "wide" | "tall" = "wide";
		let frame = 0;
		let before = 0;
		let age = 0;
		let drifted = 0;
		let position = 0;
		let velocity = 0;
		let visible = false;

		const scrolled = () => -root.getBoundingClientRect().top;

		function draw(now: number) {
			frame = 0;
			const dt = before ? Math.min((now - before) / 1000, 0.05) : 0;
			before = now;
			const calm = reduced.matches;
			const scroll = scrolled();
			const next = glide(position, scroll, velocity, view.height, dt);
			position = next.value;
			velocity = next.velocity;
			const screens = Math.max(0, position / view.height);
			const opened = calm ? 1 : Math.min(1, (screens - flight) / opening);
			if (!frozen.current) {
				age += dt;
				if (opened <= 0) drifted += drift * dt;
				lean.x += (aim.x - lean.x) * (1 - Math.exp(-3 * dt));
				lean.y += (aim.y - lean.y) * (1 - Math.exp(-3 * dt));
			}

			// Arrive from a little further back, slowing into the resting drift.
			const arrival = 1.1 * (1 - Math.min(1, age / 2.6)) ** 3;
			const camera = drifted - arrival + Math.min(screens, flight) * pace;
			// Coast to a stop while opening out.
			const coast = Math.max(0, opened);
			const coasted = pace * opening * (coast - coast ** 2 / 2);
			for (const [i, card] of cards.entries()) {
				const { ratio, [shape]: route } = photos[i];
				const ahead = 0.3 + i * gap - camera;
				const lap = Math.floor(ahead / FAR);
				const distance = Math.max(0.2, ahead - lap * FAR - coasted);
				const together = smooth(opened * 1.16 - (0.16 * i) / cards.length);
				const from = fly(route[0], ratio, distance, view);
				const to = hang(route[1], ratio, view);
				const mix = (a: number, b: number) => a + (b - a) * together;
				const width = mix(from.width, to.width);
				const sway = (3 * width) / unit(view);
				const bob = calm ? 0 : 3 * together;
				const x =
					mix(from.x, to.x) +
					lean.x * 14 * sway +
					bob * Math.sin(age * 0.5 + i * 2.4);
				const y =
					mix(from.y, to.y) +
					lean.y * 14 * sway +
					bob * Math.cos(age * 0.42 + i * 1.7);
				const haze =
					smooth((FAR - distance) / 1.2) *
					(1 - 0.55 * smooth((distance - 1.2) / (FAR - 1.2)));
				// Go pale behind the page's navigation until it has scrolled away.
				const top = view.height / 2 + y - width / ratio / 2;
				const nav = (view.width < 700 ? 60 : 76) - Math.max(0, scroll);
				const pale = 1 - 0.92 * smooth((nav - top) / 40);
				card.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${width / card.width})`;
				card.style.opacity = String(
					mix(haze, 1) * pale * (calm ? 1 : smooth(age / 0.9)),
				);
				card.style.visibility =
					Math.abs(x) < (view.width + width) / 2 &&
					Math.abs(y) < (view.height + width / ratio) / 2
						? "visible"
						: "hidden";
				card.style.zIndex = String(1000 - lap * cards.length - i);
			}
			if (!calm) request();
		}
		function request() {
			if (visible && !frame) frame = requestAnimationFrame(draw);
		}
		function measure() {
			view.width = scene.clientWidth;
			view.height = scene.clientHeight;
			const margin = view.width < 700 ? 16 : 28;
			view.clearX = text.offsetWidth / 2 + margin;
			view.clearY = text.offsetHeight / 2 + margin;
			shape =
				view.width < 700 || view.height > view.width * 1.1 ? "tall" : "wide";
			for (const [i, card] of cards.entries()) {
				// Laid out near its largest size, then scaled down.
				const width = photos[i][shape][0][3] * unit(view) * 2;
				card.style.width = `${Math.round(width)}px`;
			}
			request();
		}
		function point(e: PointerEvent) {
			if (e.pointerType !== "mouse") return;
			aim.x = 1 - (2 * e.clientX) / view.width;
			aim.y = 1 - (2 * e.clientY) / view.height;
		}
		function leave() {
			aim.x = 0;
			aim.y = 0;
		}
		const watcher = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting && !visible) {
				before = 0;
				position = scrolled();
				velocity = 0;
			}
			visible = entry.isIntersecting;
			request();
		});
		watcher.observe(root);
		const sizing = new ResizeObserver(measure);
		sizing.observe(scene);
		sizing.observe(text);
		scene.addEventListener("pointermove", point);
		scene.addEventListener("pointerleave", leave);
		reduced.addEventListener("change", measure);
		return () => {
			watcher.disconnect();
			sizing.disconnect();
			cancelAnimationFrame(frame);
			scene.removeEventListener("pointermove", point);
			scene.removeEventListener("pointerleave", leave);
			reduced.removeEventListener("change", measure);
		};
	}, []);

	return (
		<section
			ref={track}
			className="flight relative h-[calc(max(var(--stable-vh,100svh),540px)*4.4)] motion-reduce:h-[var(--stable-vh,100svh)] min-h-[540px]"
		>
			<noscript>
				<style>{".flight{height:100svh!important}"}</style>
			</noscript>
			<div
				ref={stage}
				className="sticky top-0 grid place-items-center h-[var(--stable-vh,100svh)] min-h-[540px] overflow-clip"
			>
				<div className="absolute inset-0 isolate">
					{photos.map(({ id, label, ratio }) => (
						<img
							key={id}
							src={`/orbit/${id}.webp`}
							alt={label}
							width={450}
							height={Math.round(450 / ratio)}
							draggable={false}
							className="absolute top-1/2 left-1/2 max-w-none h-auto invisible will-change-transform select-none"
							onError={(e) => {
								e.currentTarget.style.display = "none";
							}}
						/>
					))}
				</div>
				<div ref={words} className="relative text-center pointer-events-none">
					<h1 className="font-medium text-[min(12.4vw,8svh)] min-[700px]:text-[min(5.4vw,9.4svh)] tracking-[-.045em] leading-[.96]">
						Ambition
						<br />
						loves company
					</h1>
					<p className="mt-4 md:mt-6 text-[13px] md:text-sm leading-snug">
						New York, NY
						<br />
						San Francisco, CA
					</p>
				</div>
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
		</section>
	);
}
