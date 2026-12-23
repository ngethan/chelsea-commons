import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
	CROWD,
	type CrowdPhoto,
	FINALE,
	WIDTHS,
	crowdSrc,
} from "../data/crowd";
import { getDisplayEvents, isUpcoming, useToday } from "../lib/lumaEvents";

const INVITE = "invite";

/** The hero's photo of an event, matched by the event id in the photo's folder. */
const photoOf = (eventId: string): CrowdPhoto | undefined =>
	[FINALE, ...CROWD].find((photo) => photo.from.includes(`/${eventId}-`));

function stampDate(date: string): string {
	const [y, m, d] = date.split("-");
	return `${m}.${d}.${y.slice(2)}`;
}

/** Luma titles can start with an emoji or end in a bracketed host list. */
const plainTitle = (title: string) =>
	title.replace(/^[^\p{L}\p{N}]+/u, "").replace(/\s*\[[^\]]*\]\s*$/, "");

function Row({
	id,
	open,
	date,
	slot,
	children,
}: {
	id: string;
	open: boolean;
	date?: string;
	slot: React.ReactNode;
	children: React.ReactNode;
}) {
	return (
		<li
			data-row={id}
			className="flex h-[5.5rem] items-center border-border border-b md:h-28"
		>
			<span className="hidden w-32 shrink-0 text-muted-foreground text-sm tabular-nums md:block">
				{date}
			</span>
			<div
				aria-hidden="true"
				className={`h-full shrink-0 overflow-hidden transition-[width,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
					open ? "mr-4 w-24 md:mr-8 md:w-60" : "mr-0 w-0"
				}`}
			>
				{slot}
			</div>
			<div className="min-w-0 flex-1 text-[1.35rem] leading-[1.08] tracking-[-0.035em] md:text-[clamp(1.75rem,3.3vw,3.25rem)] md:leading-[1.02]">
				{children}
			</div>
		</li>
	);
}

/** Past events as a guest list. One row at a time makes room for its photo. */
export function PastEvents() {
	const today = useToday();
	const listRef = useRef<HTMLUListElement>(null);
	const events = getDisplayEvents()
		.filter((event) => !isUpcoming(event, today))
		.flatMap((event) => {
			const photo = photoOf(event.id);
			return photo ? [{ ...event, photo }] : [];
		})
		.sort((a, b) => b.date.localeCompare(a.date));
	const [open, setOpen] = useState<string | undefined>(events[0]?.id);

	// A mouse opens the row it is on. A finger has no hover, so the row crossing
	// the middle of the screen opens instead.
	useEffect(() => {
		const list = listRef.current;
		if (!list) return;
		const rowId = (node: Element) =>
			node.closest<HTMLElement>("[data-row]")?.dataset.row;
		if (window.matchMedia("(hover: hover)").matches) {
			const onOver = (event: PointerEvent) => {
				const id = rowId(event.target as Element);
				if (id) setOpen(id);
			};
			list.addEventListener("pointerover", onOver);
			return () => list.removeEventListener("pointerover", onOver);
		}
		const middle = new IntersectionObserver(
			(entries) => {
				const entry = entries.find((e) => e.isIntersecting);
				if (entry) setOpen(rowId(entry.target));
			},
			{ rootMargin: "-50% 0px -50% 0px" },
		);
		for (const row of list.children) middle.observe(row);
		return () => middle.disconnect();
	}, []);

	return (
		<section
			id="events"
			className="border-border border-t px-5 py-20 md:px-12 md:py-32"
		>
			<div className="mb-10 flex items-end justify-between gap-6 md:mb-16">
				<div>
					<h2 className="text-[clamp(2.5rem,6vw,5.5rem)] leading-none tracking-[-0.05em]">
						Past events
					</h2>
					<p className="mt-4 text-lg text-muted-foreground tracking-[-0.02em]">
						Dinners, mixers, and gatherings in New York and San Francisco.
					</p>
				</div>
				<Link
					to="/events"
					className="link-static no-underline hidden shrink-0 text-lg tracking-[-0.02em] hover:text-muted-foreground md:block"
				>
					See all →
				</Link>
			</div>

			<ul ref={listRef} className="border-border border-t">
				{events.map(({ id, title, date, photo }) => (
					<Row
						key={id}
						id={id}
						open={open === id}
						date={stampDate(date)}
						slot={
							<img
								src={crowdSrc(photo, WIDTHS[0])}
								alt=""
								loading="lazy"
								decoding="async"
								className="h-full w-24 max-w-none object-cover md:w-60"
								style={{
									objectPosition: photo.focus
										.map((f) => `${f * 100}%`)
										.join(" "),
								}}
							/>
						}
					>
						<span className="line-clamp-2">{plainTitle(title)}</span>
						<span className="mt-1 block text-muted-foreground text-xs tabular-nums tracking-normal md:hidden">
							{stampDate(date)}
						</span>
					</Row>
				))}
				<Row
					id={INVITE}
					open={open === INVITE}
					slot={<div className="h-full w-24 bg-foreground md:w-60" />}
				>
					<div className="flex items-center justify-between gap-4">
						<div>
							You (hopefully)
							<span className="mt-1 block max-w-[44ch] text-muted-foreground text-xs leading-snug tracking-normal md:text-base">
								Come to the next one and we'll get you in a photo!
							</span>
						</div>
						<Link
							to="/rsvp"
							target="_blank"
							rel="noopener noreferrer"
							className="link-static no-underline flex h-11 shrink-0 items-center bg-foreground px-5 text-background text-base tracking-normal hover:bg-foreground/85"
						>
							RSVP →
						</Link>
					</div>
				</Row>
			</ul>
			<Link
				to="/events"
				className="link-static no-underline mt-4 inline-block py-3 md:hidden"
			>
				See all →
			</Link>

			<p className="mt-20 text-[clamp(1.6rem,3.6vw,3.5rem)] leading-[1.1] tracking-[-0.04em] md:mt-32">
				Want to host or sponsor an event with us?
				<br />
				<a
					href="mailto:hey@chelseacommons.co"
					className="link-static underline decoration-1 underline-offset-[0.15em] transition-colors hover:text-muted-foreground"
				>
					hey@chelseacommons.co
				</a>
			</p>
		</section>
	);
}
