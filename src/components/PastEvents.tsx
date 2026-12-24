import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { glide } from "../lib/glide";
import {
	type CCEvent,
	getDisplayEvents,
	shortDate,
	splitEvents,
} from "../lib/lumaEvents";
import { cn } from "../lib/utils";
import { RsvpButton } from "./RsvpButton";

/**
 * A handful of events, shown most recent first. Luma id, who it was with, what it
 * was and where, and a photo in public/orbit. All of it is on the Events page. An
 * event that leaves the calendar drops out.
 */
const PICKED = new Map<string, readonly [string, string, number | null]>([
	["rlr9vjel", ["BoxGroup", "Omakase dinner, New York", null]],
	["1g5qhv6y", ["Google for Startups", "Founder panel, Atlanta", null]],
	["8whv00js", ["a16z", "Students interested in startups, Stanford", null]],
	["pibqw6aa", ["Accel", "Students interested in startups, Berkeley", null]],
	["pm7ju8nh", ["Stripe", "Dinner, New York", 28]],
	["nrletiv9", ["Ramp", "Builders Cup, a one-day hackathon, New York", 32]],
	[
		"mu0akf9q",
		[
			"General Catalyst and Mercury",
			"Founders and builders in AI and healthcare, New York",
			33,
		],
	],
]);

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
		return () => {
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

/** One line of a list: the day, the name, and what it is. */
function EventRow({
	day,
	name,
	children,
	action,
	onPointerEnter,
}: {
	day: string;
	name: string;
	children: React.ReactNode;
	action?: React.ReactNode;
	onPointerEnter?: () => void;
}) {
	return (
		<li
			onPointerEnter={onPointerEnter}
			className="grid grid-cols-[4.25rem_1fr_auto] items-baseline gap-x-2 border-t border-current/35 pt-3 pb-4 last:border-b md:grid-cols-[8.5rem_1fr_auto] md:pt-4 md:pb-5"
		>
			<span className="text-base tracking-[-.02em] md:text-xl">{day}</span>
			<div>
				<p className="text-[1.75rem] leading-[1.05] tracking-[-.04em] text-pretty md:text-[clamp(2.25rem,3.5vw,4rem)]">
					{name}
				</p>
				<p className="mt-1.5 text-base leading-snug md:text-lg">{children}</p>
			</div>
			{action}
		</li>
	);
}

/** Only there when something is on the calendar. */
function Upcoming({ events }: { events: CCEvent[] }) {
	if (!events.length) return null;
	return (
		<div className="on-blue relative mb-24 px-4 md:mb-36 md:px-10">
			<h2 className="mb-8 text-4xl tracking-[-.045em] md:mb-12 md:text-6xl">
				Upcoming events
			</h2>
			<ol className="md:w-[54vw]">
				{events.map(({ id, date, time, title, location, rsvpUrl }) => (
					<EventRow
						key={id}
						day={shortDate(date)}
						name={title}
						action={rsvpUrl && <RsvpButton href={rsvpUrl} />}
					>
						{time}, {location}
					</EventRow>
				))}
			</ol>
		</div>
	);
}

/** The list, with a print beside it that follows the event being pointed at. */
function Past({ events }: { events: CCEvent[] }) {
	const [shown, setShown] = useState<number>(32);
	const picked = events.flatMap(({ id, date }) => {
		const [name, what, photo] = PICKED.get(id) ?? [];
		return name ? [{ id, date, name, what, photo }] : [];
	});
	return (
		<div className="relative px-4 md:px-10">
			<ol className="md:w-[54vw]">
				{picked.map(({ id, date, name, what, photo }) => (
					<EventRow
						key={id}
						day={shortDate(date)}
						name={name}
						onPointerEnter={() => photo && setShown(photo)}
					>
						{what}
					</EventRow>
				))}
			</ol>
			<div
				aria-hidden="true"
				className="absolute right-10 bottom-[12%] hidden aspect-[1.38] w-[33vw] md:block"
			>
				{picked.map(
					({ id, photo }) =>
						photo && (
							<img
								key={id}
								data-up={shown === photo || undefined}
								alt=""
								loading="lazy"
								decoding="async"
								src={`/orbit/${photo}.webp`}
								className="pointed absolute inset-0 aspect-3/2 w-full rotate-[0.8deg] border-[10px] border-white bg-white object-cover"
							/>
						),
				)}
			</div>
		</div>
	);
}

export function PastEvents({ today }: { today: string }) {
	const { upcoming, past } = splitEvents(getDisplayEvents(), today);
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
			<Upcoming events={upcoming} />
			<Link
				to="/events"
				className="group relative mb-8 flex w-fit items-baseline gap-5 px-4 no-underline md:mb-12 md:gap-8 md:px-10"
			>
				<h2 className="text-4xl tracking-[-.045em] md:text-6xl">Past events</h2>
				<span className="inline-flex items-center gap-1 underline-offset-4 group-hover:underline">
					See all <ArrowUpRight size={18} />
				</span>
			</Link>
			<Past events={past} />
			<div className="h-14 md:h-24" />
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
