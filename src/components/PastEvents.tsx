import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { glide } from "../lib/glide";
import { cn } from "../lib/utils";

// File in public/print, description, width / height, tilt in degrees
const ROWS = [
	[
		["rooftop", "Laughing at the rooftop mixer", 1.237, -1.2],
		["poker", "Poker night", 1, 0.8],
		["flash", "Talking across the table at dinner", 1.199, -0.6],
	],
	[
		["pasta", "Making pasta", 1.57, 0.7],
		["talk", "Mid-story at dinner", 1.193, -1],
		["sundaes", "Sundaes at the rooftop mixer", 1.006, 1.3],
	],
] as const;

/** Slides an overflowing row sideways, tied to its own trip up the screen. */
function useGlide(direction: 1 | -1) {
	const scroller = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const root = scroller.current;
		const row = root?.firstElementChild;
		if (!root || !(row instanceof HTMLElement)) return;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let frame = 0;
		let last = 0;
		let x: number | null = null;
		function draw(now: number) {
			frame = 0;
			if (!root || !(row instanceof HTMLElement)) return;
			const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
			last = now;
			const box = root.getBoundingClientRect();
			const range = Math.max(0, row.offsetWidth - box.width);
			const trip = (innerHeight - box.top) / (innerHeight + box.height);
			const along = Math.max(0, Math.min(1, trip));
			const goal = reduced.matches
				? 0
				: -range * (direction === 1 ? along : 1 - along);
			x ??= goal;
			x = reduced.matches ? goal : glide(x, goal, dt);
			row.style.transform = x ? `translate3d(${x}px,0,0)` : "";
			if (x !== goal) request();
			else last = 0;
		}
		function request() {
			if (!frame) frame = requestAnimationFrame(draw);
		}
		const watching = new IntersectionObserver(([entry]) => {
			if (entry.isIntersecting) {
				window.addEventListener("scroll", request, { passive: true });
				request();
			} else {
				window.removeEventListener("scroll", request);
				// Off screen it can take its place at once.
				x = null;
			}
		});
		watching.observe(root);
		const sizing = new ResizeObserver(request);
		sizing.observe(root);
		reduced.addEventListener("change", request);
		// The prints come up like the buildings do, the first time they are reached.
		const rising = new IntersectionObserver(
			([entry]) => {
				const below = entry.boundingClientRect.top > innerHeight * 0.5;
				root.classList.toggle("waiting", !entry.isIntersecting && below);
				if (entry.isIntersecting || !below) rising.disconnect();
			},
			{ threshold: 0.3 },
		);
		rising.observe(root);
		return () => {
			rising.disconnect();
			cancelAnimationFrame(frame);
			watching.disconnect();
			sizing.disconnect();
			window.removeEventListener("scroll", request);
			reduced.removeEventListener("change", request);
		};
	}, [direction]);
	return scroller;
}

function Row({
	photos,
	direction,
}: { photos: (typeof ROWS)[number]; direction: 1 | -1 }) {
	return (
		<div
			ref={useGlide(direction)}
			className="prints relative overflow-x-auto overflow-y-clip [scrollbar-width:none]"
		>
			<div className="flex w-max min-w-full gap-3 px-4 py-3 md:gap-5 md:px-[9vw] md:py-4">
				{photos.map(([name, label, ratio, tilt]) => (
					<img
						key={name}
						loading="lazy"
						decoding="async"
						src={`/print/${name}.webp`}
						alt={label}
						style={{ aspectRatio: ratio, rotate: `${tilt}deg` }}
						className="box-content h-[62vw] w-auto max-w-none shrink-0 border-[7px] border-white bg-white object-cover md:h-[min(27vw,54svh)] md:border-[10px]"
					/>
				))}
			</div>
		</div>
	);
}

/** An ink drawing that redraws itself for a few seconds each time it appears. */
function Ink({ name, className }: { name: string; className: string }) {
	const box = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const root = box.current;
		if (!root) return;
		const watching = new IntersectionObserver(([entry]) => {
			root.classList.toggle("drawing", entry.isIntersecting);
		});
		watching.observe(root);
		return () => watching.disconnect();
	}, []);
	return (
		<div
			ref={box}
			aria-hidden="true"
			className={cn(
				"ink absolute aspect-square overflow-hidden pointer-events-none",
				className,
			)}
		>
			<img
				alt=""
				loading="lazy"
				decoding="async"
				src={`/print/${name}.webp`}
				className="redraw h-full w-[400%] max-w-none"
			/>
		</div>
	);
}

export function PastEvents() {
	return (
		<section className="printed relative isolate overflow-clip pt-52 pb-44 text-white md:pt-60 md:pb-36">
			<Ink
				name="arch"
				className="-right-[16%] top-[calc(200px-100vw)] w-[100vw] max-md:-scale-y-100 md:-right-[2%] md:-top-[3%] md:w-[46%]"
			/>
			<Ink
				name="drift"
				className="hidden md:block md:-right-[6%] md:-bottom-[7%] md:w-[42%]"
			/>
			<Link
				to="/events"
				className="group relative mb-8 flex w-fit items-baseline gap-5 px-4 no-underline md:mb-12 md:gap-8 md:px-10"
			>
				<h2 className="text-4xl tracking-[-.045em] md:text-6xl">Past events</h2>
				<span className="inline-flex items-center gap-1 underline-offset-4 group-hover:underline">
					See all <ArrowUpRight size={18} />
				</span>
			</Link>
			<Row photos={ROWS[0]} direction={1} />
			<Row photos={ROWS[1]} direction={-1} />
			<p className="relative mt-8 px-4 text-lg md:mt-10 md:px-10">
				Want to host or sponsor an event with us?{" "}
				<a
					href="mailto:hey@chelseacommons.co"
					className="link-static underline underline-offset-4"
				>
					hey@chelseacommons.co
				</a>
			</p>
		</section>
	);
}
