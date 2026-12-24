import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { type ComponentProps, type ReactNode, useEffect, useRef } from "react";
import { cn } from "../lib/utils";
import { InlineScript } from "./InlineScript";
import { Rsvp } from "./RsvpButton";
import { formatShortDate } from "./format-date";
import { glide } from "./glide";
import { listForToday, past, upcoming, useListing } from "./listing";

/**
 * The latest events, shown most recent first. Luma id, who it was with, and what
 * and where it was. All of it is on the Events page. An event that leaves the
 * calendar drops out.
 */
const PICKED = new Map<string, readonly [string, string]>([
	["rlr9vjel", ["BoxGroup", "Omakase dinner, New York"]],
	["1g5qhv6y", ["Google for Startups", "Founder panel, Atlanta"]],
	["8whv00js", ["a16z", "Students interested in startups, Stanford"]],
	["pibqw6aa", ["Accel", "Students interested in startups, Berkeley"]],
]);

/**
 * File in public/print, and what it shows. The first is the large one. To swap one,
 * change its line here: each is cropped to its place, whatever its shape. Unless a
 * photo is from an event in the list, don't let its description suggest it is.
 */
const PHOTOS = [
	["flash", "People talking across a table"],
	["poker", "A card game on a green table"],
	["pasta", "Friends making pasta together"],
] as const;

// Width / height and tilt in degrees of each photo's place
const PLACES = [
	[1.42, -0.6],
	[1.12, 0.8],
	[1.216, -0.7],
] as const;

/**
 * Three photos beside the list. On a phone they are one row under it, which slides
 * sideways with its own trip up the screen.
 */
function Photos() {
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
			const goal = reduced.matches ? 0 : -range * along;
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
	}, []);
	return (
		<div
			ref={scroller}
			className="relative mt-[30px] overflow-x-auto overflow-y-clip [scrollbar-width:none] md:sticky md:top-26 md:col-start-2 md:row-span-2 md:row-start-1 md:mt-0 md:mr-10 md:self-start md:overflow-visible"
		>
			<div className="flex w-max min-w-full gap-3 px-4 py-3 md:grid md:w-auto md:grid-cols-[1.12fr_1.216fr] md:gap-4 md:p-0 lg:gap-5">
				{PHOTOS.map(([name, label], place) => (
					<img
						key={name}
						loading="lazy"
						decoding="async"
						src={`/print/${name}.webp`}
						alt={label}
						style={{
							aspectRatio: PLACES[place][0],
							rotate: `${PLACES[place][1]}deg`,
						}}
						className="h-[54vw] w-auto max-w-none shrink-0 border-[7px] border-white bg-white object-cover md:h-auto md:w-full md:first:col-span-2 lg:border-[10px]"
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

function Heading({
	children,
	...all
}: { children: string } & ComponentProps<"span">) {
	return (
		<div className="group relative mb-8 flex w-fit items-baseline gap-5 lg:mb-12 lg:gap-8">
			<h2 className="text-4xl tracking-[-.045em] lg:text-6xl">{children}</h2>
			<span {...all}>
				{/* The link reaches over the heading too. */}
				<Link
					to="/rebrand/events"
					className="link-static inline-flex items-center gap-1 no-underline underline-offset-4 after:absolute after:inset-0 group-hover:underline"
				>
					See all <span className="sr-only">{children.toLowerCase()}</span>
					<ArrowUpRight size={18} />
				</Link>
			</span>
		</div>
	);
}

/** One event in a list: the day, the name, and what it is. */
function EventRow({
	day,
	name,
	children,
	rsvp,
	...shown
}: {
	day: string;
	name: string;
	children: ReactNode;
	/** Only events to come have one. They are full titles, so a little smaller. */
	rsvp?: ReactNode;
} & ComponentProps<"li">) {
	return (
		<li
			{...shown}
			className="grid grid-cols-[4.25rem_1fr] items-baseline gap-x-2 border-t border-current/35 pt-3 pb-4 lg:grid-cols-[5.5rem_1fr] lg:pt-4 lg:pb-5 xl:grid-cols-[8.5rem_1fr]"
		>
			<span className="text-base tracking-[-.02em] lg:text-xl">{day}</span>
			<div>
				<p
					className={cn(
						rsvp
							? "text-2xl lg:text-[clamp(1.75rem,2.5vw,3rem)]"
							: "text-[1.75rem] lg:text-[clamp(2.25rem,3.5vw,4rem)]",
						// After the size, which would reset the line height.
						"leading-[1.05] tracking-[-.04em] text-pretty",
					)}
				>
					{name}
				</p>
				<div className="mt-1.5 flex items-center justify-between gap-3">
					<p className="text-base leading-snug lg:text-lg">{children}</p>
					{rsvp}
				</div>
			</div>
		</li>
	);
}

/**
 * The latest events beside a few photos, led by any still to come. Every row is
 * here, and rebrand.css shows as many as fit of those that are for today.
 */
export function PastEvents() {
	const { until, after } = useListing();
	return (
		<>
			<section className="printed relative isolate overflow-clip pt-[150px] pb-[100px] text-white md:grid md:grid-cols-[46vw_calc(min(40vw,45rem)+2.5rem)] md:justify-between md:pt-26 md:pb-[110px]">
				<Ink
					name="arch"
					className="-right-[16%] top-[calc(140px-100vw)] w-[100vw] -scale-y-100 md:hidden"
				/>
				<div className="relative px-4 md:pt-[86px] md:pr-0 md:pl-10">
					{upcoming.length > 0 && (
						<div
							{...until(upcoming.at(-1)?.date)}
							className="on-blue mb-12 lg:mb-16"
						>
							{/* There are more to see until only three are left. */}
							<Heading {...until(upcoming.at(-4)?.date)}>
								Upcoming events
							</Heading>
							<ol className="soon border-b border-current/35">
								{upcoming.map((event) => (
									<EventRow
										key={event.id}
										{...until(event.date)}
										day={formatShortDate(event.date)}
										name={event.title}
										rsvp={<Rsvp event={event} className="-my-2 text-current" />}
									>
										{event.time}, {event.location}
									</EventRow>
								))}
							</ol>
						</div>
					)}
					<Heading>Past events</Heading>
					<ol className="latest border-b border-current/35">
						{past.map(({ id, date }) => {
							const [name, what] = PICKED.get(id) ?? [];
							return (
								name && (
									<EventRow
										key={id}
										{...after(date)}
										day={formatShortDate(date)}
										name={name}
									>
										{what}
									</EventRow>
								)
							);
						})}
					</ol>
				</div>
				<Photos />
				<p className="relative mt-8 px-4 text-lg md:mt-10 md:pr-0 md:pl-10">
					Want to host or sponsor an event with us?{" "}
					<a
						href="mailto:hey@chelseacommons.co"
						className="link-static underline underline-offset-4"
					>
						hey@chelseacommons.co
					</a>
				</p>
			</section>
			<InlineScript code={`(${listForToday})();`} />
		</>
	);
}
