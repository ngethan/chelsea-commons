import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef } from "react";
import { type Ends, useGlide } from "../hooks/use-glide";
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

// An overflowing row runs from one end to the other, and back on the next row.
const overflow = (box: HTMLElement, row: HTMLElement) =>
	Math.min(0, box.clientWidth - row.offsetWidth);
const leftward: Ends = (box, row) => [0, overflow(box, row)];
const rightward: Ends = (box, row) => [overflow(box, row), 0];

function Row({ photos, ends }: { photos: (typeof ROWS)[number]; ends: Ends }) {
	return (
		<div
			ref={useGlide<HTMLDivElement>(ends)}
			className="relative overflow-x-auto overflow-y-clip [scrollbar-width:none]"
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
			<Row photos={ROWS[0]} ends={leftward} />
			<Row photos={ROWS[1]} ends={rightward} />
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
